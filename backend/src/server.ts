import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { initializeDatabases } from './db/dbInit.js';
import { authLimiter, apiLimiter } from './middleware/rateLimiter.js';
import { authMiddleware, requireMinimumRole, requireRole } from './middleware/index.js';
import { getAllowedOrigins, getPublicBackendUrl, PORT } from './utils/config.js';
import { getHealthPayload } from './utils/health.js';
import { log, logError, logInfo } from './utils/logger.js';
import { ensureRuntimeDirectories } from './utils/startup.js';

import * as authController from './controllers/authController.js';
import * as queryController from './controllers/queryController.js';
import * as auditController from './controllers/auditController.js';
import * as approvalController from './controllers/approvalController.js';

dotenv.config();

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = getAllowedOrigins();

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error(`CORS blocked origin: ${origin}`));
  },
  credentials: true
}));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

app.use((req, res, next) => {
  const startedAt = Date.now();
  res.on('finish', () => {
    log('application', `${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - startedAt}ms`, {
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });
  });
  next();
});

app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || '1mb' }));

app.use('/api/', apiLimiter);

app.get('/liveness', async (_req, res) => {
  res.status(200).json(await getHealthPayload('live'));
});

app.get('/readiness', async (_req, res) => {
  const payload = await getHealthPayload('ready');
  res.status(payload.database === 'ok' ? 200 : 503).json(payload);
});

app.get('/api/health', async (_req, res) => {
  const payload = await getHealthPayload('ok');
  res.status(payload.database === 'ok' ? 200 : 503).json(payload);
});

app.post('/api/auth/register', authLimiter, authController.register);
app.post('/api/auth/login', authLimiter, authController.login);
app.post('/api/auth/refresh', authController.refresh);
app.post('/api/auth/logout', authMiddleware, authController.logout);
app.post('/api/auth/logout-all', authMiddleware, authController.logoutAllDevices);
app.get('/api/auth/sessions', authMiddleware, authController.getSessions);
app.delete('/api/auth/sessions/:sessionId', authMiddleware, authController.deleteSession);
app.get('/api/auth/verify-email', authController.verifyEmail);
app.post('/api/auth/forgot-password', authController.forgotPassword);
app.post('/api/auth/reset-password', authController.resetPassword);
app.post('/api/auth/change-password', authMiddleware, authController.changePassword);

app.post('/api/auth/2fa/enable', authMiddleware, authController.enable2FA);
app.post('/api/auth/2fa/verify', authMiddleware, authController.verify2FA);
app.post('/api/auth/2fa/disable', authMiddleware, authController.disable2FA);

app.get('/api/users', authMiddleware, requireMinimumRole('Admin'), authController.getUsers);
app.put('/api/users/:userId/role', authMiddleware, requireMinimumRole('Admin'), authController.updateUserRole);

app.post('/api/queries/translate', authMiddleware, requireMinimumRole('Analyst'), queryController.translatePrompt);
app.post('/api/queries/schema-inspect', authMiddleware, requireMinimumRole('Analyst'), queryController.inspectSchema);
app.post('/api/queries/dry-run', authMiddleware, requireMinimumRole('Analyst'), queryController.dryRunQuery);
app.post('/api/queries/execute', authMiddleware, requireMinimumRole('Analyst'), queryController.executeQuery);
app.post('/api/queries/optimize', authMiddleware, requireMinimumRole('Analyst'), queryController.optimizeQueryPlan);
app.post('/api/queries/validate', authMiddleware, requireMinimumRole('Analyst'), queryController.validateQuery);

app.get('/api/approval-requests', authMiddleware, requireRole(['Super Admin']), approvalController.listApprovalRequests);
app.get('/api/approval-requests/:requestId', authMiddleware, requireRole(['Super Admin']), approvalController.getApprovalRequest);
app.post('/api/approval-requests/:requestId/approve', authMiddleware, requireRole(['Super Admin']), approvalController.approveRequest);
app.post('/api/approval-requests/:requestId/reject', authMiddleware, requireRole(['Super Admin']), approvalController.rejectRequest);

app.get('/api/audit-logs', authMiddleware, requireMinimumRole('Admin'), auditController.getAuditLogs);
app.get('/api/audit-logs/stats', authMiddleware, requireMinimumRole('Admin'), auditController.getSecurityStats);
app.get('/api/audit-logs/export-csv', authMiddleware, requireMinimumRole('Admin'), auditController.exportCSV);
app.get('/api/audit-logs/export-pdf', authMiddleware, requireMinimumRole('Admin'), auditController.exportPDF);

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Resource not found' });
});

app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logError('[UNHANDLED EXCEPTION]', { path: req.originalUrl, message: err.message, stack: err.stack });
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'An unexpected internal server error occurred.'
  });
});

async function startServer() {
  ensureRuntimeDirectories();
  await initializeDatabases();
  app.listen(PORT, () => {
    logInfo(`QueryCraft AI Secure Backend active at ${getPublicBackendUrl()}`, {
      port: PORT,
      allowedOrigins
    });
  });
}

startServer().catch(err => {
  logError('Failed to start server', err);
});


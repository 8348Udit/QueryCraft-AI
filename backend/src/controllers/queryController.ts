import { Response } from 'express';
import { getMockDb, getSystemDb, runQuery, allQuery, getQuery } from '../db/dbInit.js';
import { scanPrompt, analyzeSqlQuery } from '../services/promptSecurity.js';
import { analyzePrompt, localTranslate, geminiTranslate } from '../utils/nlpTranslator.js';
import { AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { optimizeQuery } from '../utils/queryOptimizer.js';
import { validateAndFormatSQL } from '../utils/sqlValidator.js';
import { createApprovalRequest } from './approvalController.js';
import { sendApprovalRequestEmail } from '../services/emailService.js';
import { log } from '../utils/logger.js';

const MODIFICATION_PATTERN = /^\s*(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE)\b/i;

export async function translatePrompt(req: AuthenticatedRequest, res: Response) {
  const { prompt, schemaTemplate, apiKey, dbEngine } = req.body;
  if (!prompt || !schemaTemplate) {
    return res.status(400).json({ success: false, message: 'Prompt and schemaTemplate are required.' });
  }

  // 1. Scan prompt for injections
  const scan = scanPrompt(prompt);
  if (!scan.isSafe) {
    return res.status(400).json({ success: false, message: scan.reason });
  }

  try {
    let queries;
    if (apiKey) {
      queries = await geminiTranslate(prompt, schemaTemplate, apiKey, dbEngine || 'sqlite');
    } else {
      queries = localTranslate(prompt, schemaTemplate, dbEngine || 'sqlite');
    }

    const promptAnalysis = analyzePrompt(prompt, schemaTemplate);
    const schemaUnderstanding = {
      tables: schemaTemplate.tables.map((table: any) => ({
        name: table.name,
        columns: table.columns,
        primaryKeys: table.columns.filter((col: any) => col.isPrimaryKey).map((col: any) => col.name),
        foreignKeys: table.foreignKeys || []
      })),
      relationships: promptAnalysis.relationships,
      mappedEntities: {
        tables: promptAnalysis.mappedTables,
        columns: promptAnalysis.mappedColumns
      }
    };

    return res.status(200).json({ success: true, queries, promptAnalysis, schemaUnderstanding });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
}

export async function dryRunQuery(req: AuthenticatedRequest, res: Response) {
  const { sql } = req.body;
  if (!sql) {
    return res.status(400).json({ success: false, message: 'SQL query is required.' });
  }

  try {
    const analysis = await analyzeSqlQuery(sql);
    return res.status(200).json({ success: true, analysis });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
}

export async function executeQuery(req: AuthenticatedRequest, res: Response) {
  const { sql, schemaId, prompt } = req.body;
  const user = req.user;
  if (!user) return res.sendStatus(401);

  if (!sql) {
    return res.status(400).json({ success: false, message: 'SQL query is required.' });
  }

  const cleanSql = sql.trim();
  const isSelect = cleanSql.toUpperCase().startsWith('SELECT');
  const isModification = MODIFICATION_PATTERN.test(cleanSql);

  // 1. RBAC authorization checks
  const role = user.role;
  if (role === 'Viewer') {
    return res.status(403).json({ 
      success: false, 
      message: 'Access Denied: Viewers do not have permissions to execute queries.' 
    });
  }

  if (!isSelect && !['Database Manager', 'Admin', 'Super Admin'].includes(role)) {
    return res.status(403).json({ 
      success: false, 
      message: `Access Denied: Role '${role}' does not have permission to execute modification queries (INSERT, UPDATE, DELETE, etc.).` 
    });
  }

  // 2. Perform risk assessment for logs
  const analysis = await analyzeSqlQuery(cleanSql);

  const mockDb = getMockDb();
  const sysDb = getSystemDb();
  const startTime = Date.now();
  const ipAddress = req.ip || '127.0.0.1';
  const deviceInfo = req.headers['user-agent'] || 'Unknown Browser';

  if (isModification && role !== 'Super Admin') {
    try {
      const requester = await getQuery<any>(sysDb, 'SELECT email FROM users WHERE id = ?', [user.id]);
      if (!requester?.email) {
        return res.status(400).json({ success: false, message: 'Requester email could not be resolved for approval workflow.' });
      }

      const approval = await createApprovalRequest({
        userId: user.id,
        username: user.username,
        email: requester.email,
        role: user.role,
        prompt: prompt || '',
        sql: cleanSql,
        databaseName: schemaId || 'mock_execution',
        clientIp: ipAddress,
        deviceInfo: String(deviceInfo)
      });

      const superAdminEmail = process.env.SUPER_ADMIN_EMAIL;
      if (superAdminEmail) {
        await sendApprovalRequestEmail(superAdminEmail, {
          requesterName: user.username,
          requesterEmail: requester.email,
          requesterRole: user.role,
          requestId: approval.requestId,
          prompt: prompt || 'Manual SQL execution',
          sql: cleanSql,
          affectedTables: approval.affectedTables,
          estimatedRows: approval.analysis.affectedRowsEstimate || 0,
          riskLevel: approval.analysis.riskLevel,
          createdAt: new Date().toISOString(),
          ipAddress
        }).catch(error => log('email', 'Super Admin approval notification failed.', error));
      } else {
        log('approval-requests', 'SUPER_ADMIN_EMAIL is not configured. Approval request was stored but no email was sent.');
      }

      return res.status(202).json({
        success: true,
        requiresApproval: true,
        requestId: approval.requestId,
        message: 'Your request has been submitted for Super Admin approval.'
      });
    } finally {
      mockDb.close();
      sysDb.close();
    }
  }

  try {
    let rows: any[] = [];
    let rowsAffected = 0;
    
    // Execute query in isolated SQLite DB
    if (isSelect) {
      rows = await allQuery(mockDb, cleanSql);
      rowsAffected = rows.length;
    } else {
      // For updates, inserts, deletes
      await new Promise<void>((resolve, reject) => {
        mockDb.run(cleanSql, function (err) {
          if (err) reject(err);
          else {
            rowsAffected = this.changes;
            resolve();
          }
        });
      });
    }

    const executionTimeMs = Date.now() - startTime;

    // Log query execution audit trail
    await runQuery(sysDb, 
      `INSERT INTO audit_logs (user_id, username, role, action, generated_sql, executed_sql, execution_status, rows_affected, execution_time_ms, ip_address, device_info, risk_level) 
       VALUES (?, ?, ?, 'EXECUTE', NULL, ?, 'SUCCESS', ?, ?, ?, ?, ?)`,
      [user.id, user.username, user.role, cleanSql, rowsAffected, executionTimeMs, ipAddress, deviceInfo, analysis.riskLevel]
    );

    return res.status(200).json({
      success: true,
      data: isSelect ? rows : null,
      rowsAffected,
      executionTimeMs,
      riskLevel: analysis.riskLevel
    });

  } catch (error: any) {
    const executionTimeMs = Date.now() - startTime;
    // Log query execution failure audit trail
    await runQuery(sysDb, 
      `INSERT INTO audit_logs (user_id, username, role, action, generated_sql, executed_sql, execution_status, rows_affected, execution_time_ms, ip_address, device_info, risk_level) 
       VALUES (?, ?, ?, 'EXECUTE', NULL, ?, 'FAILED', 0, ?, ?, ?, ?)`,
      [user.id, user.username, user.role, cleanSql, executionTimeMs, ipAddress, deviceInfo, analysis.riskLevel]
    );

    // Standardized error response without stack trace
    return res.status(400).json({ 
      success: false, 
      message: `Database Execution Error: ${error.message}` 
    });
  } finally {
    mockDb.close();
    sysDb.close();
  }
}

export async function optimizeQueryPlan(req: AuthenticatedRequest, res: Response) {
  const { sql, schemaId } = req.body;
  if (!sql || !schemaId) {
    return res.status(400).json({ success: false, message: 'SQL query and schemaId are required.' });
  }

  try {
    const optimization = await optimizeQuery(sql, schemaId);
    return res.status(200).json({ success: true, optimization });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
}

export async function validateQuery(req: AuthenticatedRequest, res: Response) {
  const { sql } = req.body;
  if (sql === undefined) {
    return res.status(400).json({ success: false, message: 'sql is required.' });
  }

  try {
    const validation = validateAndFormatSQL(sql);
    return res.status(200).json({ success: true, validation });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
}

export async function inspectSchema(req: AuthenticatedRequest, res: Response) {
  const { schemaTemplate, prompt = '' } = req.body;
  if (!schemaTemplate) {
    return res.status(400).json({ success: false, message: 'schemaTemplate is required.' });
  }

  const promptAnalysis = analyzePrompt(prompt, schemaTemplate);
  return res.status(200).json({
    success: true,
    schemaUnderstanding: {
      tables: schemaTemplate.tables.map((table: any) => ({
        name: table.name,
        columns: table.columns,
        primaryKeys: table.columns.filter((col: any) => col.isPrimaryKey).map((col: any) => col.name),
        foreignKeys: table.foreignKeys || []
      })),
      relationships: promptAnalysis.relationships,
      mappedEntities: {
        tables: promptAnalysis.mappedTables,
        columns: promptAnalysis.mappedColumns
      }
    },
    promptAnalysis
  });
}

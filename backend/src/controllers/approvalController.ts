import crypto from 'crypto';
import { Response } from 'express';
import { allQuery, getMockDb, getQuery, getSystemDb, runQuery } from '../db/dbInit.js';
import { AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { analyzeSqlQuery } from '../services/promptSecurity.js';
import { sendApprovalStatusEmail } from '../services/emailService.js';
import { log } from '../utils/logger.js';

const MODIFICATION_PATTERN = /^\s*(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE)\b/i;

function isModificationSql(sql: string) {
  return MODIFICATION_PATTERN.test(sql.trim());
}

function makeRequestId() {
  return `APR-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

async function executeApprovedSql(sql: string) {
  const mockDb = getMockDb();
  const startTime = Date.now();
  try {
    let rowsModified = 0;
    await new Promise<void>((resolve, reject) => {
      mockDb.run(sql, function (err) {
        if (err) reject(err);
        else {
          rowsModified = this.changes || 0;
          resolve();
        }
      });
    });
    return {
      success: true,
      executionTime: Date.now() - startTime,
      rowsModified,
      result: `Executed successfully. Rows modified: ${rowsModified}.`
    };
  } finally {
    mockDb.close();
  }
}

export async function createApprovalRequest(params: {
  userId: number;
  username: string;
  email: string;
  role: string;
  prompt?: string;
  sql: string;
  databaseName?: string;
  clientIp: string;
  deviceInfo: string;
}) {
  const sysDb = getSystemDb();
  const requestId = makeRequestId();
  const analysis = await analyzeSqlQuery(params.sql);
  const affectedTables = analysis.tablesAffected.join(', ');

  try {
    await runQuery(
      sysDb,
      `INSERT INTO approval_requests (
        request_id, user_id, username, email, role, prompt, generated_sql, database_name,
        affected_tables, estimated_rows, risk_level, status, client_ip, device_info
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)`,
      [
        requestId,
        params.userId,
        params.username,
        params.email,
        params.role,
        params.prompt || '',
        params.sql,
        params.databaseName || 'mock_execution',
        affectedTables,
        analysis.affectedRowsEstimate || analysis.rowsUpdatedEstimate || analysis.rowsDeletedEstimate || 0,
        analysis.riskLevel,
        params.clientIp,
        params.deviceInfo
      ]
    );

    await runQuery(
      sysDb,
      `INSERT INTO audit_logs (user_id, username, role, action, generated_sql, execution_status, rows_affected, execution_time_ms, ip_address, device_info, risk_level)
       VALUES (?, ?, ?, 'APPROVAL_REQUEST', ?, 'PENDING', ?, 0, ?, ?, ?)`,
      [
        params.userId,
        params.username,
        params.role,
        params.sql,
        analysis.affectedRowsEstimate || 0,
        params.clientIp,
        params.deviceInfo,
        analysis.riskLevel
      ]
    );

    return { requestId, analysis, affectedTables };
  } finally {
    sysDb.close();
  }
}

export async function listApprovalRequests(req: AuthenticatedRequest, res: Response) {
  const { status, search, sortBy = 'created_at', sortDir = 'DESC' } = req.query;
  const sysDb = getSystemDb();

  const allowedSort = new Set(['created_at', 'updated_at', 'risk_level', 'estimated_rows', 'username', 'status']);
  const sortColumn = allowedSort.has(String(sortBy)) ? String(sortBy) : 'created_at';
  const direction = String(sortDir).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  try {
    let sql = 'SELECT * FROM approval_requests WHERE 1=1';
    const params: any[] = [];

    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (search) {
      sql += ' AND (request_id LIKE ? OR username LIKE ? OR email LIKE ? OR generated_sql LIKE ? OR prompt LIKE ?)';
      const value = `%${search}%`;
      params.push(value, value, value, value, value);
    }

    sql += ` ORDER BY ${sortColumn} ${direction} LIMIT 500`;
    const requests = await allQuery(sysDb, sql, params);
    return res.status(200).json({ success: true, requests });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function getApprovalRequest(req: AuthenticatedRequest, res: Response) {
  const sysDb = getSystemDb();
  try {
    const request = await getQuery(sysDb, 'SELECT * FROM approval_requests WHERE request_id = ?', [req.params.requestId]);
    if (!request) return res.status(404).json({ success: false, message: 'Approval request not found.' });

    const analysis = await analyzeSqlQuery(request.generated_sql);
    return res.status(200).json({ success: true, request, impact: analysis });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function approveRequest(req: AuthenticatedRequest, res: Response) {
  if (!req.user) return res.sendStatus(401);
  const sysDb = getSystemDb();
  const ipAddress = req.ip || '127.0.0.1';
  const deviceInfo = req.headers['user-agent'] || 'Unknown Browser';

  try {
    const request = await getQuery<any>(sysDb, 'SELECT * FROM approval_requests WHERE request_id = ?', [req.params.requestId]);
    if (!request) return res.status(404).json({ success: false, message: 'Approval request not found.' });
    if (request.status !== 'Pending') return res.status(409).json({ success: false, message: `Request is already ${request.status}.` });
    if (!isModificationSql(request.generated_sql)) return res.status(400).json({ success: false, message: 'Only modification SQL requests require approval.' });

    const execution = await executeApprovedSql(request.generated_sql);
    const approvedBy = req.user.username;
    const now = new Date().toISOString();

    await runQuery(
      sysDb,
      `UPDATE approval_requests
       SET status = 'Approved', approved_by = ?, approved_at = ?, updated_at = CURRENT_TIMESTAMP,
           execution_result = ?, execution_time = ?, rows_modified = ?
       WHERE request_id = ?`,
      [approvedBy, now, execution.result, execution.executionTime, execution.rowsModified, request.request_id]
    );

    await runQuery(
      sysDb,
      `INSERT INTO audit_logs (user_id, username, role, action, generated_sql, executed_sql, execution_status, rows_affected, execution_time_ms, ip_address, device_info, risk_level)
       VALUES (?, ?, ?, 'APPROVE_EXECUTE', ?, ?, 'APPROVED', ?, ?, ?, ?, ?)`,
      [req.user.id, req.user.username, req.user.role, request.generated_sql, request.generated_sql, execution.rowsModified, execution.executionTime, ipAddress, deviceInfo, request.risk_level]
    );

    await sendApprovalStatusEmail(
      request.email,
      'Database Modification Request Approved',
      `Your request ${request.request_id} was approved by ${approvedBy}. ${execution.result}`
    ).catch(error => log('email', 'Approval notification failed.', error));

    return res.status(200).json({ success: true, message: 'Request approved and SQL executed successfully.', execution });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function rejectRequest(req: AuthenticatedRequest, res: Response) {
  if (!req.user) return res.sendStatus(401);
  const { reason } = req.body;
  const sysDb = getSystemDb();
  const ipAddress = req.ip || '127.0.0.1';
  const deviceInfo = req.headers['user-agent'] || 'Unknown Browser';

  if (!reason || String(reason).trim().length < 3) {
    return res.status(400).json({ success: false, message: 'A rejection reason is required.' });
  }

  try {
    const request = await getQuery<any>(sysDb, 'SELECT * FROM approval_requests WHERE request_id = ?', [req.params.requestId]);
    if (!request) return res.status(404).json({ success: false, message: 'Approval request not found.' });
    if (request.status !== 'Pending') return res.status(409).json({ success: false, message: `Request is already ${request.status}.` });

    const rejectedBy = req.user.username;
    const now = new Date().toISOString();

    await runQuery(
      sysDb,
      `UPDATE approval_requests
       SET status = 'Rejected', rejected_by = ?, rejected_at = ?, rejection_reason = ?, updated_at = CURRENT_TIMESTAMP
       WHERE request_id = ?`,
      [rejectedBy, now, String(reason).trim(), request.request_id]
    );

    await runQuery(
      sysDb,
      `INSERT INTO audit_logs (user_id, username, role, action, generated_sql, execution_status, rows_affected, execution_time_ms, ip_address, device_info, risk_level)
       VALUES (?, ?, ?, 'REJECT_APPROVAL', ?, 'REJECTED', 0, 0, ?, ?, ?)`,
      [req.user.id, req.user.username, req.user.role, request.generated_sql, ipAddress, deviceInfo, request.risk_level]
    );

    await sendApprovalStatusEmail(
      request.email,
      'Database Modification Request Rejected',
      `Your request ${request.request_id} was rejected by ${rejectedBy}. Reason: ${String(reason).trim()}`
    ).catch(error => log('email', 'Rejection notification failed.', error));

    return res.status(200).json({ success: true, message: 'Request rejected successfully.' });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

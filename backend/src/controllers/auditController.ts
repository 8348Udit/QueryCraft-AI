import { Response } from 'express';
import PDFDocument from 'pdfkit';
import { getSystemDb, allQuery, getQuery } from '../db/dbInit.js';
import { AuthenticatedRequest } from '../middleware/authMiddleware.js';

export async function getAuditLogs(req: AuthenticatedRequest, res: Response) {
  const { username, role, action, riskLevel, search } = req.query;
  const sysDb = getSystemDb();

  try {
    let query = 'SELECT * FROM audit_logs WHERE 1=1';
    const params: any[] = [];

    if (username) {
      query += ' AND username = ?';
      params.push(username);
    }
    if (role) {
      query += ' AND role = ?';
      params.push(role);
    }
    if (action) {
      query += ' AND action = ?';
      params.push(action);
    }
    if (riskLevel) {
      query += ' AND risk_level = ?';
      params.push(riskLevel);
    }
    if (search) {
      query += ' AND (executed_sql LIKE ? OR username LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }

    query += ' ORDER BY created_at DESC LIMIT 500';

    const logs = await allQuery(sysDb, query, params);
    return res.status(200).json({ success: true, logs });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function getSecurityStats(req: AuthenticatedRequest, res: Response) {
  const sysDb = getSystemDb();
  try {
    // 1. Active Users (users with sessions last active within 15 minutes)
    const activeTimeThreshold = Date.now() - 15 * 60 * 1000;
    const activeUsersRow = await getQuery(sysDb, 
      'SELECT COUNT(DISTINCT user_id) as count FROM sessions WHERE last_active > ?', 
      [activeTimeThreshold]
    );

    // 2. Failed Login attempts & lockouts
    const failedLoginsRow = await getQuery(sysDb, 
      "SELECT COUNT(*) as count FROM audit_logs WHERE action = 'LOCKOUT' OR (action = 'LOGIN' AND execution_status = 'FAILED')"
    );

    // 3. High/Critical Risk query count
    const highRiskRow = await getQuery(sysDb, 
      "SELECT COUNT(*) as count FROM audit_logs WHERE action = 'EXECUTE' AND risk_level IN ('HIGH', 'CRITICAL')"
    );

    // 4. Total query execution counts
    const totalExecutesRow = await getQuery(sysDb, 
      "SELECT COUNT(*) as count FROM audit_logs WHERE action = 'EXECUTE'"
    );

    // 5. Recent security events (lockouts & high risk queries)
    const recentEvents = await allQuery(sysDb, 
      `SELECT * FROM audit_logs 
       WHERE action = 'LOCKOUT' OR risk_level IN ('HIGH', 'CRITICAL') 
       ORDER BY created_at DESC LIMIT 10`
    );

    // 6. Database storage metrics (mock stats for UI dashboard visual completeness)
    const dbMetrics = {
      systemHealth: 'Healthy',
      storageUsedMb: 2.4,
      connectionPoolSize: 10,
      activeConnections: 3
    };

    // 7. Activity history (last 7 days counts)
    const dailyActivity = await allQuery(sysDb, 
      `SELECT date(created_at) as date, count(*) as count 
       FROM audit_logs 
       WHERE created_at >= datetime('now', '-7 days')
       GROUP BY date(created_at)
       ORDER BY date`
    );

    return res.status(200).json({
      success: true,
      stats: {
        activeUsers: activeUsersRow?.count || 0,
        failedLogins: failedLoginsRow?.count || 0,
        highRiskQueries: highRiskRow?.count || 0,
        totalExecutes: totalExecutesRow?.count || 0,
        recentEvents,
        dailyActivity,
        dbMetrics
      }
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function exportCSV(req: AuthenticatedRequest, res: Response) {
  const sysDb = getSystemDb();
  try {
    const logs = await allQuery(sysDb, 'SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 1000');
    
    let csv = 'ID,User ID,Username,Role,Action,Executed SQL,Status,Rows Affected,Execution Time (ms),IP Address,Device,Risk Level,Timestamp\n';
    
    for (const log of logs) {
      const sqlEscaped = (log.executed_sql || '').replace(/"/g, '""');
      const deviceEscaped = (log.device_info || '').replace(/"/g, '""');
      csv += `${log.id},${log.user_id || ''},"${log.username || ''}","${log.role || ''}","${log.action || ''}","${sqlEscaped}","${log.execution_status || ''}",${log.rows_affected || 0},${log.execution_time_ms || 0},"${log.ip_address || ''}","${deviceEscaped}","${log.risk_level || ''}","${log.created_at || ''}"\n`;
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="querycraft_security_audit.csv"');
    return res.status(200).send(csv);
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function exportPDF(req: AuthenticatedRequest, res: Response) {
  const sysDb = getSystemDb();
  try {
    const logs = await allQuery(sysDb, 'SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100');

    const doc = new PDFDocument({ margin: 30 });
    
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="querycraft_security_audit.pdf"');
    
    doc.pipe(res);

    // Title / Header
    doc.fontSize(20).text('QueryCraft AI Security Audit Report', { align: 'center' });
    doc.fontSize(10).text(`Generated at: ${new Date().toISOString()}`, { align: 'center' });
    doc.moveDown(2);

    doc.fontSize(12).text('Recent Security Events & Operations (Last 100 Logs):');
    doc.moveDown(1);

    for (const log of logs) {
      doc.fontSize(9).fillColor('#222')
        .text(`[${log.created_at}] - User: ${log.username || 'N/A'} (${log.role || 'N/A'}) | Action: ${log.action} | Status: ${log.execution_status}`);
      doc.fontSize(8).fillColor('#666')
        .text(`IP: ${log.ip_address} | Risk Level: ${log.risk_level} | Time: ${log.execution_time_ms}ms | Affected Rows: ${log.rows_affected || 0}`);
      
      if (log.executed_sql) {
        doc.fontSize(8).fillColor('#0066cc')
          .text(`SQL: ${log.executed_sql.substring(0, 150)}${log.executed_sql.length > 150 ? '...' : ''}`);
      }
      doc.moveDown(0.5);
      
      // Draw horizontal line
      doc.moveTo(30, doc.y).lineTo(570, doc.y).strokeColor('#ddd').stroke();
      doc.moveDown(0.5);
    }

    doc.end();
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

import sqlite3 from 'sqlite3';
import { getMockDb, getQuery } from '../db/dbInit.js';

export interface SecurityScanResult {
  isSafe: boolean;
  reason?: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  requiresConfirmation: boolean;
  affectedRowsEstimate: number;
  rowsReturnedEstimate: number;
  rowsUpdatedEstimate: number;
  rowsDeletedEstimate: number;
  tablesAffected: string[];
  estimatedExecutionCost: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  estimatedExecutionTimeMs: number;
  warnings: string[];
}

// Prompt Injection Blacklist Patterns
const INJECTION_PATTERNS = [
  /ignore previous/i,
  /ignore the rules/i,
  /bypass safety/i,
  /system prompt/i,
  /sql injection/i,
  /override role/i,
  /you are now a/i,
  /act as/i
];

// Dangerous SQL commands
const CRITICAL_COMMANDS = ['DROP', 'TRUNCATE', 'ALTER', 'CREATE', 'GRANT', 'REVOKE'];
const HIGH_COMMANDS = ['DELETE', 'UPDATE', 'INSERT INTO'];

export function scanPrompt(prompt: string): { isSafe: boolean; reason?: string } {
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(prompt)) {
      return {
        isSafe: false,
        reason: 'Suspicious prompt pattern detected. The action was blocked by QueryCraft Security Shield.'
      };
    }
  }
  return { isSafe: true };
}

export async function analyzeSqlQuery(sql: string): Promise<SecurityScanResult> {
  const cleanSql = sql.toUpperCase().replace(/\s+/g, ' ');
  const originalSql = sql.trim();
  let riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = 'LOW';
  let requiresConfirmation = false;
  let affectedRowsEstimate = 0;
  let rowsReturnedEstimate = 0;
  let rowsUpdatedEstimate = 0;
  let rowsDeletedEstimate = 0;
  const tablesAffected: string[] = [];
  const warnings: string[] = [];

  // 1. Detect command types
  const hasCritical = CRITICAL_COMMANDS.some(cmd => cleanSql.includes(cmd));
  const hasHigh = HIGH_COMMANDS.some(cmd => cleanSql.includes(cmd));

  if (hasCritical) {
    riskLevel = 'CRITICAL';
    requiresConfirmation = true;
    warnings.push('DDL or privilege-changing command detected. Confirm before running because schema or permissions may be changed.');
  } else if (hasHigh) {
    riskLevel = 'HIGH';
    requiresConfirmation = true;
    warnings.push('Data modification command detected. Review the affected rows before execution.');
  } else if (cleanSql.includes('SELECT')) {
    riskLevel = 'LOW';
  } else {
    riskLevel = 'MEDIUM'; // Fallback
  }

  // 2. Estimate affected rows for modification queries
  if (cleanSql.includes('UPDATE') && !cleanSql.includes('WHERE')) warnings.push('UPDATE without WHERE can modify every row in the table.');
  if (cleanSql.includes('DELETE') && !cleanSql.includes('WHERE')) warnings.push('DELETE without WHERE can remove every row in the table.');
  if (cleanSql.includes('DROP')) warnings.push('DROP permanently removes database objects.');
  if (cleanSql.includes('TRUNCATE')) warnings.push('TRUNCATE removes all rows and often bypasses row-level recovery workflows.');
  if (cleanSql.includes('ALTER')) warnings.push('ALTER changes table structure and may break dependent queries.');

  const tablePatterns = [
    /\bFROM\s+([`"\[]?[\w]+[`"\]]?)/gi,
    /\bJOIN\s+([`"\[]?[\w]+[`"\]]?)/gi,
    /\bUPDATE\s+([`"\[]?[\w]+[`"\]]?)/gi,
    /\bINTO\s+([`"\[]?[\w]+[`"\]]?)/gi,
    /\bTABLE\s+([`"\[]?[\w]+[`"\]]?)/gi
  ];
  tablePatterns.forEach(pattern => {
    let match;
    while ((match = pattern.exec(originalSql)) !== null) {
      const tableName = match[1].replace(/[`"\[\]]/g, '');
      if (!tablesAffected.includes(tableName)) tablesAffected.push(tableName);
    }
  });

  if (cleanSql.includes('SELECT') || hasHigh || hasCritical) {
    const mockDb = getMockDb();
    try {
      // Find table name in query
      // Very simple extraction: e.g., UPDATE <table_name> SET ..., DELETE FROM <table_name> ...
      let tableName = '';
      if (cleanSql.includes('UPDATE ')) {
        const parts = sql.split(/update\s+/i);
        if (parts.length > 1) {
          tableName = parts[1].trim().split(/\s+/)[0];
        }
      } else if (cleanSql.includes('FROM ')) {
        const parts = sql.split(/from\s+/i);
        if (parts.length > 1) {
          tableName = parts[1].trim().split(/\s+/)[0];
        }
      } else if (cleanSql.includes('INSERT INTO ')) {
        const parts = sql.split(/insert\s+into\s+/i);
        if (parts.length > 1) {
          tableName = parts[1].trim().split(/\s+/)[0];
        }
      }

      // Remove backticks/quotes
      tableName = tableName.replace(/[`"']/g, '');

      if (tableName) {
        // Query current count in SQLite
        const countQuery = `SELECT COUNT(*) as count FROM ${tableName}`;
        const row = await getQuery<{ count: number }>(mockDb, countQuery);
        if (row) {
          // If DELETE or UPDATE has no WHERE clause, it affects all rows!
          const hasWhere = cleanSql.includes('WHERE');
          if (hasWhere) {
            // Estimate a subset (e.g. 10% or at least 1-2 rows)
            affectedRowsEstimate = Math.max(1, Math.round(row.count * 0.15));
          } else {
            affectedRowsEstimate = row.count;
          }
          if (cleanSql.includes('SELECT')) {
            rowsReturnedEstimate = cleanSql.includes('WHERE') ? Math.max(1, Math.round(row.count * 0.25)) : row.count;
            affectedRowsEstimate = rowsReturnedEstimate;
          }
          if (cleanSql.includes('UPDATE')) rowsUpdatedEstimate = affectedRowsEstimate;
          if (cleanSql.includes('DELETE')) rowsDeletedEstimate = affectedRowsEstimate;
        }
      }
    } catch (e) {
      // If table doesn't exist yet, or parsing fails, return default fallback
      affectedRowsEstimate = 1;
    } finally {
      mockDb.close();
    }
  }

  const estimatedExecutionCost =
    riskLevel === 'CRITICAL' ? 'CRITICAL' :
    cleanSql.includes('JOIN') || cleanSql.includes('SELECT *') || !cleanSql.includes('WHERE') ? 'MEDIUM' :
    riskLevel === 'HIGH' ? 'HIGH' : 'LOW';
  const estimatedExecutionTimeMs = Math.max(5, Math.min(5000, (affectedRowsEstimate || rowsReturnedEstimate || 1) * (cleanSql.includes('JOIN') ? 8 : 3)));

  return {
    isSafe: true,
    riskLevel,
    requiresConfirmation,
    affectedRowsEstimate,
    rowsReturnedEstimate,
    rowsUpdatedEstimate,
    rowsDeletedEstimate,
    tablesAffected,
    estimatedExecutionCost,
    estimatedExecutionTimeMs,
    warnings
  };
}

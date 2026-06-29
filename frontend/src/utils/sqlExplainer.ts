import type { SchemaTemplate } from '../db/schemaTemplates';

export interface ExplanationStep {
  title: string;
  detail: string;
  type: 'select' | 'from' | 'join' | 'where' | 'group' | 'order' | 'limit' | 'modify' | 'insert' | 'delete';
}

export interface QueryExplanation {
  summary: string;
  steps: ExplanationStep[];
}

export interface ImpactWarning {
  severity: 'low' | 'medium' | 'high';
  message: string;
  suggestion: string;
}

export interface QueryImpact {
  estimatedRowsAffected: number;
  operationType: 'read' | 'write' | 'delete' | 'insert';
  affectedTables: string[];
  warnings: ImpactWarning[];
  optimizations: string[];
}

// Extract clauses helper
function getClause(sql: string, keyword: string, nextKeywords: string[]): string {
  const upperSql = sql.toUpperCase();
  const index = upperSql.indexOf(keyword.toUpperCase());
  if (index === -1) return '';

  const start = index + keyword.length;
  let end = sql.length;

  for (const next of nextKeywords) {
    const nextIndex = upperSql.indexOf(next.toUpperCase(), start);
    if (nextIndex !== -1 && nextIndex < end) {
      end = nextIndex;
    }
  }

  return sql.substring(start, end).trim();
}

export function explainSql(sql: string, _schema: SchemaTemplate): QueryExplanation {
  const cleanSql = sql.trim().replace(/\s+/g, ' ');
  const upperSql = cleanSql.toUpperCase();
  const steps: ExplanationStep[] = [];
  let summary = '';

  if (upperSql.startsWith('SELECT')) {
    const selectStr = getClause(cleanSql, 'SELECT', ['FROM']);
    const fromStr = getClause(cleanSql, 'FROM', ['WHERE', 'GROUP BY', 'ORDER BY', 'LIMIT']);
    const whereStr = getClause(cleanSql, 'WHERE', ['GROUP BY', 'ORDER BY', 'LIMIT']);
    const groupByStr = getClause(cleanSql, 'GROUP BY', ['ORDER BY', 'LIMIT']);
    const orderByStr = getClause(cleanSql, 'ORDER BY', ['LIMIT']);
    const limitStr = getClause(cleanSql, 'LIMIT', []);

    summary = `This query retrieves data from the database schema.`;

    // FROM and JOINs
    if (fromStr) {
      const joinParts = fromStr.split(/\s+(?:INNER\s+|LEFT\s+)?JOIN\s+/i);
      const primaryTable = joinParts[0].trim().split(/\s+/)[0];
      
      steps.push({
        title: `Target Primary Table`,
        detail: `Starts scanning the primary table "${primaryTable}".`,
        type: 'from'
      });

      for (let i = 1; i < joinParts.length; i++) {
        const joinPart = joinParts[i].trim();
        const onIndex = joinPart.toUpperCase().indexOf(' ON ');
        const tableName = onIndex !== -1 ? joinPart.substring(0, onIndex).trim().split(/\s+/)[0] : joinPart;
        const condition = onIndex !== -1 ? joinPart.substring(onIndex + 4).trim() : '';

        steps.push({
          title: `Join with ${tableName}`,
          detail: `Merges records from "${tableName}" using matching keys: ${condition || 'implicit criteria'}.`,
          type: 'join'
        });
      }
    }

    // WHERE clause
    if (whereStr) {
      steps.push({
        title: `Filter Criteria (WHERE)`,
        detail: `Filters rows matching condition: "${whereStr}". Non-matching records are excluded.`,
        type: 'where'
      });
    }

    // GROUP BY clause
    if (groupByStr) {
      steps.push({
        title: `Grouping Rows (GROUP BY)`,
        detail: `Groups rows by the values in the "${groupByStr}" column(s) for aggregating values.`,
        type: 'group'
      });
    }

    // SELECT projections
    if (selectStr) {
      const isAgg = /count|sum|avg|min|max/i.test(selectStr);
      steps.push({
        title: isAgg ? `Calculate Aggregates` : `Select Columns`,
        detail: selectStr.trim() === '*' 
          ? `Retrieves all columns from the matched records.` 
          : `Retrieves and displays only these attributes: ${selectStr}.`,
        type: 'select'
      });
    }

    // ORDER BY clause
    if (orderByStr) {
      const direction = orderByStr.toUpperCase().includes('DESC') ? 'descending' : 'ascending';
      const colName = orderByStr.split(/\s+/)[0];
      steps.push({
        title: `Sorting Records`,
        detail: `Sorts the output rows in ${direction} order of "${colName}".`,
        type: 'order'
      });
    }

    // LIMIT clause
    if (limitStr) {
      steps.push({
        title: `Row Limit`,
        detail: `Restricts the final output to a maximum of ${limitStr} records.`,
        type: 'limit'
      });
    }

  } else if (upperSql.startsWith('UPDATE')) {
    const updateTable = getClause(cleanSql, 'UPDATE', ['SET']).trim();
    const setClause = getClause(cleanSql, 'SET', ['WHERE']).trim();
    const whereStr = getClause(cleanSql, 'WHERE', []).trim();

    summary = `This query modifies existing data in the table "${updateTable}".`;

    steps.push({
      title: `Identify Target Table`,
      detail: `Targets the table "${updateTable}" for a write operation.`,
      type: 'from'
    });

    steps.push({
      title: `Update Field Attributes`,
      detail: `Assigns new values to fields: "${setClause}".`,
      type: 'modify'
    });

    if (whereStr) {
      steps.push({
        title: `Filter Targets (WHERE)`,
        detail: `Applies modifications only to records matching: "${whereStr}".`,
        type: 'where'
      });
    } else {
      steps.push({
        title: `Target All Rows`,
        detail: `WARNING: No filter criteria specified. This changes EVERY row in the "${updateTable}" table!`,
        type: 'where'
      });
    }

  } else if (upperSql.startsWith('DELETE FROM')) {
    const deleteTable = getClause(cleanSql, 'DELETE FROM', ['WHERE']).trim();
    const whereStr = getClause(cleanSql, 'WHERE', []).trim();

    summary = `This query deletes data from the table "${deleteTable}".`;

    steps.push({
      title: `Identify Target Table`,
      detail: `Targets the table "${deleteTable}" for data removal.`,
      type: 'from'
    });

    if (whereStr) {
      steps.push({
        title: `Filter Targets (WHERE)`,
        detail: `Deletes only records matching condition: "${whereStr}".`,
        type: 'delete'
      });
    } else {
      steps.push({
        title: `Target All Rows`,
        detail: `WARNING: No filter criteria specified. This DELETES ALL records in the "${deleteTable}" table!`,
        type: 'delete'
      });
    }

  } else if (upperSql.startsWith('INSERT INTO')) {
    const insertTable = getClause(cleanSql, 'INSERT INTO', ['VALUES', '(']).trim();
    const valuesStr = cleanSql.match(/VALUES\s*\((.*?)\)/i)?.[1] || '';

    summary = `This query inserts a new row into the table "${insertTable}".`;

    steps.push({
      title: `Target Table`,
      detail: `Selects the table "${insertTable}" to add new values.`,
      type: 'from'
    });

    steps.push({
      title: `Insert Record Values`,
      detail: `Appends a new record with values: (${valuesStr}).`,
      type: 'insert'
    });
  }

  return { summary, steps };
}

export function analyzeImpact(
  sql: string,
  dbData: Record<string, any[]>,
  schema: SchemaTemplate
): QueryImpact {
  const cleanSql = sql.trim().replace(/\s+/g, ' ');
  const upperSql = cleanSql.toUpperCase();

  let operationType: 'read' | 'write' | 'delete' | 'insert' = 'read';
  const affectedTables: string[] = [];
  const warnings: ImpactWarning[] = [];
  const optimizations: string[] = [];
  let estimatedRowsAffected = 0;

  // 1. Determine operation type and tables
  schema.tables.forEach(table => {
    // Check if table name is in SQL query text
    const escapedName = table.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const tableRegex = new RegExp(`\\b${escapedName}\\b`, 'i');
    if (tableRegex.test(cleanSql)) {
      affectedTables.push(table.name);
    }
  });

  if (upperSql.startsWith('SELECT')) {
    operationType = 'read';
  } else if (upperSql.startsWith('UPDATE')) {
    operationType = 'write';
  } else if (upperSql.startsWith('DELETE FROM')) {
    operationType = 'delete';
  } else if (upperSql.startsWith('INSERT INTO')) {
    operationType = 'insert';
  }

  // 2. Estimate rows and gather warnings
  const primaryTable = affectedTables[0] || (schema.tables[0] ? schema.tables[0].name : '');
  const totalRowsInTable = dbData[primaryTable] ? dbData[primaryTable].length : 0;
  const whereStr = getClause(cleanSql, 'WHERE', ['GROUP BY', 'ORDER BY', 'LIMIT']);

  if (operationType === 'read') {
    // Read count estimation
    if (whereStr) {
      // Guess around 40% of database matches if there's a filter
      estimatedRowsAffected = Math.max(1, Math.round(totalRowsInTable * 0.4));
    } else {
      estimatedRowsAffected = totalRowsInTable;
    }

    const limitStr = getClause(cleanSql, 'LIMIT', []);
    if (limitStr) {
      const limitVal = parseInt(limitStr, 10);
      if (!isNaN(limitVal)) {
        estimatedRowsAffected = Math.min(estimatedRowsAffected, limitVal);
      }
    }

    // Check for Join warnings
    if (upperSql.includes('JOIN') && !upperSql.includes('ON')) {
      warnings.push({
        severity: 'medium',
        message: 'Cartesian Product Risk',
        suggestion: 'This query executes a JOIN without an ON condition. It will match every row of Table A with every row of Table B, causing server strain.'
      });
    }

    // Select * checks
    if (upperSql.includes('SELECT *')) {
      optimizations.push('Avoid selecting "*" - fetch only necessary columns to minimize memory footprint and transfer latency.');
    }

    // Check for filter indexing
    if (whereStr) {
      const firstCol = whereStr.split(/\s*(?:[>=<]|LIKE|IN)\s*/i)[0].trim().replace(/['"`]/g, '');
      const cleanCol = firstCol.includes('.') ? firstCol.split('.')[1] : firstCol;
      
      const targetTableSchema = schema.tables.find(t => t.name === primaryTable);
      const isPk = targetTableSchema?.columns.find(c => c.name === cleanCol)?.isPrimaryKey;

      if (cleanCol && !isPk) {
        optimizations.push(`Consider indexing "${primaryTable}.${cleanCol}" to accelerate filter lookups (currently running an O(N) table scan).`);
      }
    }

  } else if (operationType === 'write') {
    if (!whereStr) {
      estimatedRowsAffected = totalRowsInTable;
      warnings.push({
        severity: 'high',
        message: 'Unrestricted Write Hazard',
        suggestion: 'No WHERE clause detected. This operation updates EVERY single record in the table. Make sure to specify a filter.'
      });
    } else {
      estimatedRowsAffected = Math.max(1, Math.round(totalRowsInTable * 0.3));
    }

  } else if (operationType === 'delete') {
    if (!whereStr) {
      estimatedRowsAffected = totalRowsInTable;
      warnings.push({
        severity: 'high',
        message: 'Unrestricted Deletion Hazard',
        suggestion: 'No WHERE filter detected. This statement DELETES ALL records from the table, clearing your database.'
      });
    } else {
      estimatedRowsAffected = Math.max(1, Math.round(totalRowsInTable * 0.2));
    }
    
    if (estimatedRowsAffected > 0 && estimatedRowsAffected === totalRowsInTable) {
      warnings.push({
        severity: 'medium',
        message: 'Truncate Table Alternative',
        suggestion: 'To delete all records in production, TRUNCATE is faster and uses fewer log resources than DELETE FROM.'
      });
    }

  } else if (operationType === 'insert') {
    estimatedRowsAffected = 1;
  }

  return {
    estimatedRowsAffected,
    operationType,
    affectedTables,
    warnings,
    optimizations
  };
}

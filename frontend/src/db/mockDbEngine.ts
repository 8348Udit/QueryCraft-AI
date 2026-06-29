import { SCHEMA_TEMPLATES } from './schemaTemplates';
import type { SchemaTemplate } from './schemaTemplates';

export interface ExecutionResult {
  success: boolean;
  rows?: any[];
  columns?: string[];
  affectedRows?: number;
  error?: string;
  executionTimeMs: number;
}

export class MockDatabase {
  private schema: SchemaTemplate;
  private data: Record<string, any[]>;

  constructor(schemaId: string) {
    const template = SCHEMA_TEMPLATES.find(s => s.id === schemaId) || SCHEMA_TEMPLATES[0];
    this.schema = JSON.parse(JSON.stringify(template)); // Deep clone
    this.data = JSON.parse(JSON.stringify(template.seedData)); // Deep clone
  }

  public getSchema(): SchemaTemplate {
    return this.schema;
  }

  public getData(): Record<string, any[]> {
    return this.data;
  }

  public resetData() {
    const template = SCHEMA_TEMPLATES.find(s => s.id === this.schema.id) || SCHEMA_TEMPLATES[0];
    this.data = JSON.parse(JSON.stringify(template.seedData));
  }

  public execute(sql: string): ExecutionResult {
    const startTime = performance.now();
    const cleanSql = sql.trim().replace(/;+$/, '').replace(/\s+/g, ' ');
    const lowerSql = cleanSql.toLowerCase();

    try {
      if (lowerSql.startsWith('select')) {
        const result = this.executeSelect(cleanSql);
        return { ...result, executionTimeMs: Math.round((performance.now() - startTime) * 100) / 100 };
      } else if (lowerSql.startsWith('update')) {
        const result = this.executeUpdate(cleanSql);
        return { ...result, executionTimeMs: Math.round((performance.now() - startTime) * 100) / 100 };
      } else if (lowerSql.startsWith('insert into')) {
        const result = this.executeInsert(cleanSql);
        return { ...result, executionTimeMs: Math.round((performance.now() - startTime) * 100) / 100 };
      } else if (lowerSql.startsWith('delete from')) {
        const result = this.executeDelete(cleanSql);
        return { ...result, executionTimeMs: Math.round((performance.now() - startTime) * 100) / 100 };
      } else {
        throw new Error(`Unsupported SQL command. This engine supports SELECT, INSERT INTO, UPDATE, and DELETE FROM operations.`);
      }
    } catch (e: any) {
      return {
        success: false,
        error: e.message || 'Unknown database execution error',
        executionTimeMs: Math.round((performance.now() - startTime) * 100) / 100
      };
    }
  }

  // Parse helper to extract clauses
  private extractClause(sql: string, keyword: string, nextKeywords: string[]): string {
    const upperSql = sql.toUpperCase();
    const keyIndex = upperSql.indexOf(keyword.toUpperCase());
    if (keyIndex === -1) return '';

    const startPos = keyIndex + keyword.length;
    let endPos = sql.length;

    for (const nextKey of nextKeywords) {
      const nextIndex = upperSql.indexOf(nextKey.toUpperCase(), startPos);
      if (nextIndex !== -1 && nextIndex < endPos) {
        endPos = nextIndex;
      }
    }

    return sql.substring(startPos, endPos).trim();
  }

  private executeSelect(sql: string): Omit<ExecutionResult, 'executionTimeMs'> {
    // Keywords in order for SELECT: SELECT, FROM, JOIN (handled separately), WHERE, GROUP BY, ORDER BY, LIMIT
    const selectContent = this.extractClause(sql, 'SELECT', ['FROM']);
    const fromContent = this.extractClause(sql, 'FROM', ['WHERE', 'GROUP BY', 'ORDER BY', 'LIMIT']);
    const whereContent = this.extractClause(sql, 'WHERE', ['GROUP BY', 'ORDER BY', 'LIMIT']);
    const orderByContent = this.extractClause(sql, 'ORDER BY', ['LIMIT']);
    const limitContent = this.extractClause(sql, 'LIMIT', []);

    if (!selectContent || !fromContent) {
      throw new Error("Syntax error: SELECT query must contain both SELECT and FROM clauses.");
    }

    // 1. Identify primary table and JOINs
    // Simple Join Parsing: FROM TableA JOIN TableB ON TableA.col = TableB.col
    
    // Split FROM content by JOIN statements
    // e.g., "Students s JOIN Enrollments e ON s.student_id = e.student_id"
    const fromParts = fromContent.split(/\s+(?:INNER\s+|LEFT\s+)?JOIN\s+/i);
    const primaryTablePart = fromParts[0].trim();
    
    // Parse primary table name and optional alias
    const primaryTableTokens = primaryTablePart.split(/\s+/);
    const primaryTableName = primaryTableTokens[0];
    const primaryAlias = primaryTableTokens.length > 1 ? primaryTableTokens[1] : undefined;

    if (!this.data[primaryTableName]) {
      throw new Error(`Table "${primaryTableName}" does not exist in the active schema.`);
    }

    let joinedRows = [...this.data[primaryTableName]];
    // Map initial table columns to include table prefix/alias
    joinedRows = joinedRows.map(row => {
      const newRow: Record<string, any> = {};
      Object.keys(row).forEach(key => {
        newRow[`${primaryTableName}.${key}`] = row[key];
        if (primaryAlias) newRow[`${primaryAlias}.${key}`] = row[key];
        // Keep bare column name for simple queries without ambiguities
        newRow[key] = row[key];
      });
      return newRow;
    });

    // Parse subsequent JOIN clauses
    for (let i = 1; i < fromParts.length; i++) {
      const joinPart = fromParts[i].trim();
      const onIndex = joinPart.toUpperCase().indexOf(' ON ');
      if (onIndex === -1) {
        throw new Error("Syntax error: JOIN clause requires an ON condition.");
      }
      
      const tableInfo = joinPart.substring(0, onIndex).trim();
      const conditionStr = joinPart.substring(onIndex + 4).trim();
      const conditionParts = conditionStr.split(/\s*=\s*/);

      if (conditionParts.length !== 2) {
        throw new Error("Syntax error: JOIN ON condition must be in the format 'TableA.col = TableB.col'.");
      }

      const tableTokens = tableInfo.split(/\s+/);
      const joinTableName = tableTokens[0];
      const joinAlias = tableTokens.length > 1 ? tableTokens[1] : undefined;

      if (!this.data[joinTableName]) {
        throw new Error(`Table "${joinTableName}" referenced in JOIN does not exist.`);
      }

      const joinTableRows = this.data[joinTableName];
      const col1 = conditionParts[0].trim();
      const col2 = conditionParts[1].trim();

      const newJoinedRows: any[] = [];

      // Determine JOIN type (check the raw SQL string around the join keyword)
      // For simplicity, we default to INNER JOIN unless LEFT JOIN is specified
      const isLeftJoin = sql.toUpperCase().includes(`LEFT JOIN ${joinTableName.toUpperCase()}`) || 
                          sql.toUpperCase().includes(`LEFT JOIN ${joinInfoString(joinTableName, joinAlias)}`);

      joinedRows.forEach(leftRow => {
        let matchFound = false;
        joinTableRows.forEach(rightRow => {
          // Prepare a temporary right row with prefix/alias mappings
          const tempRightRow: Record<string, any> = {};
          Object.keys(rightRow).forEach(key => {
            tempRightRow[`${joinTableName}.${key}`] = rightRow[key];
            if (joinAlias) tempRightRow[`${joinAlias}.${key}`] = rightRow[key];
            tempRightRow[key] = rightRow[key];
          });

          // Check ON condition
          const val1 = leftRow[col1] !== undefined ? leftRow[col1] : tempRightRow[col1];
          const val2 = leftRow[col2] !== undefined ? leftRow[col2] : tempRightRow[col2];

          if (val1 !== undefined && val2 !== undefined && String(val1) === String(val2)) {
            newJoinedRows.push({ ...leftRow, ...tempRightRow });
            matchFound = true;
          }
        });

        if (!matchFound && isLeftJoin) {
          // Keep left row, pad right row fields with NULL
          const nullRightRow: Record<string, any> = {};
          const targetTable = this.schema.tables.find(t => t.name === joinTableName);
          if (targetTable) {
            targetTable.columns.forEach(col => {
              nullRightRow[`${joinTableName}.${col.name}`] = null;
              if (joinAlias) nullRightRow[`${joinAlias}.${col.name}`] = null;
              // Only nullify if not already present from left table
              if (nullRightRow[col.name] === undefined) {
                nullRightRow[col.name] = null;
              }
            });
          }
          newJoinedRows.push({ ...leftRow, ...nullRightRow });
        }
      });

      joinedRows = newJoinedRows;
    }

    function joinInfoString(name: string, alias?: string): string {
      return alias ? `${name.toUpperCase()} ${alias.toUpperCase()}` : name.toUpperCase();
    }

    // 2. Apply WHERE filters
    let filteredRows = joinedRows;
    if (whereContent) {
      filteredRows = filteredRows.filter(row => this.evaluateWhereCondition(row, whereContent));
    }

    // 3. Handle Aggregations & Group By
    // Detect if selecting aggregate functions: COUNT(*), SUM(col), AVG(col), MIN(col), MAX(col)
    const selectFields = selectContent.split(',').map(f => f.trim());
    const isAggregating = selectFields.some(f => 
      /^(count|sum|avg|min|max)\(/i.test(f)
    );

    let processedRows: any[] = [];
    let resultColumns: string[] = [];

    if (isAggregating) {
      // Create a single grouped record if no GROUP BY, otherwise group by column
      // (For this mock engine, we implement simple global aggregates and simple grouped aggregates)
      const groupByContent = this.extractClause(sql, 'GROUP BY', ['ORDER BY', 'LIMIT']);
      
      if (groupByContent) {
        // Grouped aggregation
        const groups: Record<string, any[]> = {};
        filteredRows.forEach(row => {
          const groupVal = String(row[groupByContent] ?? '');
          if (!groups[groupVal]) groups[groupVal] = [];
          groups[groupVal].push(row);
        });

        processedRows = Object.keys(groups).map(groupKey => {
          const groupRows = groups[groupKey];
          const newRow: Record<string, any> = {};
          // Keep grouping key
          newRow[groupByContent] = groupRows[0][groupByContent];
          
          selectFields.forEach(field => {
            const aggMatch = field.match(/^(count|sum|avg|min|max)\((.*?)\)(?:\s+as\s+(\w+))?/i);
            if (aggMatch) {
              const func = aggMatch[1].toLowerCase();
              const col = aggMatch[2].trim().replace(/['"`]/g, '');
              const alias = aggMatch[3] || field;

              newRow[alias] = this.calculateAggregate(groupRows, func, col);
            } else if (field.trim() === groupByContent) {
              // already added
            } else {
              // Just pick first row value for non-aggregates
              newRow[field] = groupRows[0][field];
            }
          });
          return newRow;
        });

        // Set result columns
        resultColumns = selectFields.map(f => {
          const aliasMatch = f.match(/.*\s+as\s+(\w+)/i);
          return aliasMatch ? aliasMatch[1] : f;
        });
      } else {
        // Global aggregation (single row result)
        const newRow: Record<string, any> = {};
        selectFields.forEach(field => {
          const aggMatch = field.match(/^(count|sum|avg|min|max)\((.*?)\)(?:\s+as\s+(\w+))?/i);
          if (aggMatch) {
            const func = aggMatch[1].toLowerCase();
            const col = aggMatch[2].trim().replace(/['"`]/g, '');
            const alias = aggMatch[3] || field;

            newRow[alias] = this.calculateAggregate(filteredRows, func, col);
          } else {
            // Throw error if selecting normal columns along with global aggregate
            if (field !== '*') {
              newRow[field] = filteredRows.length > 0 ? filteredRows[0][field] : null;
            }
          }
        });
        processedRows = [newRow];
        resultColumns = Object.keys(newRow);
      }
    } else {
      // Normal SELECT (no aggregation)
      processedRows = filteredRows.map(row => {
        const newRow: Record<string, any> = {};
        if (selectContent.trim() === '*') {
          // Extract base columns for the primary and joined tables (remove prefixed ones to look like normal SQL result)
          const baseTableCols = new Set<string>();
          this.schema.tables.forEach(t => {
            if (sql.includes(t.name) || t.name === primaryTableName) {
              t.columns.forEach(c => baseTableCols.add(c.name));
            }
          });
          
          baseTableCols.forEach(col => {
            if (row[col] !== undefined) {
              newRow[col] = row[col];
            }
          });

          if (Object.keys(newRow).length === 0) {
            return row; // Fallback to raw prefixes if we can't map
          }
          return newRow;
        } else {
          selectFields.forEach(field => {
            // Check for alias: column AS alias or column alias
            const aliasMatch = field.match(/(.*?)\s+AS\s+(\w+)/i) || field.match(/(.*?)\s+(\w+)/i);
            let colName = field;
            let displayName = field;

            if (aliasMatch) {
              // Make sure it wasn't a keyword like "ORDER BY" or similar
              const firstPart = aliasMatch[1].trim();
              const secondPart = aliasMatch[2].trim();
              if (!['WHERE', 'FROM', 'JOIN', 'ON'].includes(secondPart.toUpperCase())) {
                colName = firstPart;
                displayName = secondPart;
              }
            }

            // Strip quotes
            colName = colName.replace(/['"`]/g, '');

            newRow[displayName] = row[colName] !== undefined ? row[colName] : null;
          });
          return newRow;
        }
      });

      if (processedRows.length > 0) {
        resultColumns = Object.keys(processedRows[0]);
      } else {
        // Guess columns based on SELECT fields
        resultColumns = selectContent.trim() === '*' ? 
          this.schema.tables.find(t => t.name === primaryTableName)?.columns.map(c => c.name) || [] : 
          selectFields.map(f => {
            const aliasMatch = f.match(/(.*?)\s+AS\s+(\w+)/i) || f.match(/(.*?)\s+(\w+)/i);
            return aliasMatch ? aliasMatch[2] : f;
          });
      }
    }

    // 4. ORDER BY Sorting
    if (orderByContent) {
      const orderTokens = orderByContent.split(/\s+/);
      const orderCol = orderTokens[0].replace(/['"`]/g, '');
      const isDesc = orderTokens.length > 1 && orderTokens[1].toUpperCase() === 'DESC';

      processedRows.sort((a, b) => {
        let valA = a[orderCol];
        let valB = b[orderCol];

        if (valA === undefined) {
          // Look inside prefixed properties
          const keyA = Object.keys(a).find(k => k.endsWith(`.${orderCol}`));
          if (keyA) valA = a[keyA];
        }
        if (valB === undefined) {
          const keyB = Object.keys(b).find(k => k.endsWith(`.${orderCol}`));
          if (keyB) valB = b[keyB];
        }

        if (valA === null || valA === undefined) return isDesc ? 1 : -1;
        if (valB === null || valB === undefined) return isDesc ? -1 : 1;

        if (typeof valA === 'number' && typeof valB === 'number') {
          return isDesc ? valB - valA : valA - valB;
        }

        const strA = String(valA).toLowerCase();
        const strB = String(valB).toLowerCase();

        if (strA < strB) return isDesc ? 1 : -1;
        if (strA > strB) return isDesc ? -1 : 1;
        return 0;
      });
    }

    // 5. LIMIT clause
    if (limitContent) {
      const limitVal = parseInt(limitContent, 10);
      if (!isNaN(limitVal)) {
        processedRows = processedRows.slice(0, limitVal);
      }
    }

    return {
      success: true,
      rows: processedRows,
      columns: resultColumns,
      affectedRows: processedRows.length
    };
  }

  private executeUpdate(sql: string): Omit<ExecutionResult, 'executionTimeMs'> {
    // UPDATE Table SET col1 = val1, col2 = val2 WHERE condition
    const updateContent = this.extractClause(sql, 'UPDATE', ['SET']);
    const setContent = this.extractClause(sql, 'SET', ['WHERE']);
    const whereContent = this.extractClause(sql, 'WHERE', []);

    if (!updateContent || !setContent) {
      throw new Error("Syntax error: UPDATE query must contain SET assignment clause.");
    }

    const tableName = updateContent.trim();
    if (!this.data[tableName]) {
      throw new Error(`Table "${tableName}" does not exist in the active schema.`);
    }

    // Parse SET pairs: col1 = val1, col2 = val2
    const setPairs = setContent.split(',').map(s => s.trim());
    const assignments: Array<{ col: string; expr: string }> = [];

    setPairs.forEach(pair => {
      const parts = pair.split(/\s*=\s*/);
      if (parts.length !== 2) {
        throw new Error(`Syntax error in SET clause: "${pair}"`);
      }
      assignments.push({ col: parts[0].trim(), expr: parts[1].trim() });
    });

    let affectedCount = 0;
    const tableData = this.data[tableName];

    const updatedData = tableData.map(row => {
      // Check WHERE filter
      const matches = whereContent ? this.evaluateWhereCondition(row, whereContent) : true;

      if (matches) {
        affectedCount++;
        const newRow = { ...row };
        assignments.forEach(assign => {
          const targetCol = assign.col;
          const expression = assign.expr;

          // Check if updating column exists
          if (row[targetCol] === undefined) {
            throw new Error(`Column "${targetCol}" does not exist in table "${tableName}".`);
          }

          // Evaluate mathematical expressions like "Salary * 1.10" or "Salary + 500"
          if (expression.startsWith(targetCol)) {
            const mathMatch = expression.substring(targetCol.length).trim();
            const operatorMatch = mathMatch.match(/^([\+\-\*\/])\s*(.*)$/);
            if (operatorMatch) {
              const op = operatorMatch[1];
              const val = parseFloat(operatorMatch[2].trim());
              const currentVal = parseFloat(row[targetCol]);

              if (!isNaN(currentVal) && !isNaN(val)) {
                if (op === '+') newRow[targetCol] = currentVal + val;
                if (op === '-') newRow[targetCol] = currentVal - val;
                if (op === '*') newRow[targetCol] = currentVal * val;
                if (op === '/') newRow[targetCol] = currentVal / val;
              }
            }
          } else {
            // Direct assignment (remove quotes for strings, parse numbers)
            let val: any = expression.replace(/['"`]/g, '');
            if (!isNaN(expression as any) && expression !== '') {
              val = Number(expression);
            }
            newRow[targetCol] = val;
          }
        });
        return newRow;
      }
      return row;
    });

    this.data[tableName] = updatedData;

    return {
      success: true,
      affectedRows: affectedCount
    };
  }

  private executeDelete(sql: string): Omit<ExecutionResult, 'executionTimeMs'> {
    // DELETE FROM Table WHERE condition
    const fromContent = this.extractClause(sql, 'DELETE FROM', ['WHERE']);
    const whereContent = this.extractClause(sql, 'WHERE', []);

    if (!fromContent) {
      throw new Error("Syntax error: DELETE query must specify target table via DELETE FROM.");
    }

    const tableName = fromContent.trim();
    if (!this.data[tableName]) {
      throw new Error(`Table "${tableName}" does not exist.`);
    }

    const tableData = this.data[tableName];
    let affectedCount = 0;

    const remainingData = tableData.filter(row => {
      const matches = whereContent ? this.evaluateWhereCondition(row, whereContent) : true;
      if (matches) {
        affectedCount++;
        return false; // Exclude from remaining
      }
      return true; // Keep
    });

    this.data[tableName] = remainingData;

    return {
      success: true,
      affectedRows: affectedCount
    };
  }

  private executeInsert(sql: string): Omit<ExecutionResult, 'executionTimeMs'> {
    // INSERT INTO Table (col1, col2) VALUES (val1, val2)
    const tablePart = this.extractClause(sql, 'INSERT INTO', ['VALUES', '(']);
    const colsPart = sql.match(/\((.*?)\)\s*VALUES/i);
    const valsPart = sql.match(/VALUES\s*\((.*?)\)/i);

    if (!tablePart || !valsPart) {
      throw new Error("Syntax error: INSERT INTO query must specify table and VALUES.");
    }

    const tableName = tablePart.trim();
    if (!this.data[tableName]) {
      throw new Error(`Table "${tableName}" does not exist.`);
    }

    const tableSchema = this.schema.tables.find(t => t.name === tableName);
    if (!tableSchema) {
      throw new Error(`Schema metadata for table "${tableName}" not found.`);
    }

    const values = valsPart[1].split(',').map(v => v.trim().replace(/['"`]/g, ''));
    let columns: string[] = [];

    if (colsPart) {
      columns = colsPart[1].split(',').map(c => c.trim());
    } else {
      // If no columns specified, assume matching schema table columns order
      columns = tableSchema.columns.map(c => c.name);
    }

    if (columns.length !== values.length) {
      throw new Error("Insertion error: Number of columns does not match number of values.");
    }

    // Build the new row using schema column defaults where columns are omitted
    const newRow: Record<string, any> = {};
    tableSchema.columns.forEach(col => {
      const valIdx = columns.indexOf(col.name);
      if (valIdx !== -1) {
        const rawVal = values[valIdx];
        if (rawVal === 'NULL') {
          newRow[col.name] = null;
        } else if (!isNaN(rawVal as any) && rawVal !== '') {
          newRow[col.name] = Number(rawVal);
        } else {
          newRow[col.name] = rawVal;
        }
      } else {
        // Not provided, check if nullable or has primary key autoincrement
        if (col.isPrimaryKey && col.type === 'INT') {
          // Auto-increment primary key
          const maxVal = this.data[tableName].reduce((max, r) => Math.max(max, Number(r[col.name] || 0)), 0);
          newRow[col.name] = maxVal + 1;
        } else if (col.isNullable) {
          newRow[col.name] = null;
        } else {
          throw new Error(`Field "${col.name}" is not nullable and has no default value.`);
        }
      }
    });

    // Check unique key constraint on Primary Key
    const primaryKeyCol = tableSchema.columns.find(c => c.isPrimaryKey);
    if (primaryKeyCol) {
      const pkName = primaryKeyCol.name;
      const duplicate = this.data[tableName].find(r => String(r[pkName]) === String(newRow[pkName]));
      if (duplicate) {
        throw new Error(`Constraint violation: Duplicate entry "${newRow[pkName]}" for primary key "${pkName}".`);
      }
    }

    this.data[tableName].push(newRow);

    return {
      success: true,
      affectedRows: 1
    };
  }

  // Evaluate simple WHERE filters in JavaScript
  private evaluateWhereCondition(row: Record<string, any>, conditionStr: string): boolean {
    // Basic support for: col = val, col > val, col < val, col LIKE val, col IN (val1, val2)
    // Supports AND / OR operator split
    const uppercaseCond = conditionStr.toUpperCase();
    
    // Check OR split
    if (uppercaseCond.includes(' OR ')) {
      const orParts = conditionStr.split(/\s+OR\s+/i);
      return orParts.some(part => this.evaluateSingleCondition(row, part));
    }

    // Check AND split
    if (uppercaseCond.includes(' AND ')) {
      const andParts = conditionStr.split(/\s+AND\s+/i);
      return andParts.every(part => this.evaluateSingleCondition(row, part));
    }

    return this.evaluateSingleCondition(row, conditionStr);
  }

  private evaluateSingleCondition(row: Record<string, any>, cond: string): boolean {
    cond = cond.trim();
    // Operators list: >=, <=, !=, <>, =, >, <, LIKE, IN
    const operators = ['>=', '<=', '!=', '<>', '=', '>', '<', ' LIKE ', ' IN '];
    let foundOperator = '';
    let opIndex = -1;

    for (const op of operators) {
      const idx = cond.toUpperCase().indexOf(op);
      if (idx !== -1) {
        foundOperator = op;
        opIndex = idx;
        break;
      }
    }

    if (opIndex === -1) {
      // Check if it's "IS NULL" or "IS NOT NULL"
      if (cond.toUpperCase().endsWith(' IS NULL')) {
        const col = cond.substring(0, cond.toUpperCase().lastIndexOf(' IS NULL')).trim().replace(/['"`]/g, '');
        return this.getRowValue(row, col) === null || this.getRowValue(row, col) === undefined;
      }
      if (cond.toUpperCase().endsWith(' IS NOT NULL')) {
        const col = cond.substring(0, cond.toUpperCase().lastIndexOf(' IS NOT NULL')).trim().replace(/['"`]/g, '');
        const val = this.getRowValue(row, col);
        return val !== null && val !== undefined;
      }
      return true; // Unknown condition, pass through
    }

    const col = cond.substring(0, opIndex).trim().replace(/['"`]/g, '');
    const valStr = cond.substring(opIndex + foundOperator.length).trim();
    const rowVal = this.getRowValue(row, col);

    const operatorClean = foundOperator.trim().toUpperCase();

    if (operatorClean === 'IN') {
      // e.g. IN ('IT', 'HR') -> match values inside brackets
      const match = valStr.match(/\((.*?)\)/);
      if (!match) return false;
      const listVals = match[1].split(',').map(v => v.trim().replace(/['"`]/g, ''));
      return listVals.includes(String(rowVal));
    }

    // Parse comparison values
    let compVal: any = valStr.replace(/['"`]/g, '');
    
    // Handle numeric comparison
    if (!isNaN(compVal as any) && compVal !== '') {
      compVal = Number(compVal);
    }

    // Perform clean data comparison
    const rVal = (typeof compVal === 'number' && !isNaN(Number(rowVal))) ? Number(rowVal) : rowVal;

    switch (operatorClean) {
      case '=':
        return String(rVal).toLowerCase() === String(compVal).toLowerCase();
      case '>=':
        return (rVal as any) >= (compVal as any);
      case '<=':
        return (rVal as any) <= (compVal as any);
      case '>':
        return (rVal as any) > (compVal as any);
      case '<':
        return (rVal as any) < (compVal as any);
      case '!=':
      case '<>':
        return String(rVal).toLowerCase() !== String(compVal).toLowerCase();
      case 'LIKE':
        // Convert SQL LIKE '%' wildcard to JS Regex
        const regexStr = '^' + String(compVal)
          .replace(/%/g, '.*')
          .replace(/_/g, '.') + '$';
        const regex = new RegExp(regexStr, 'i');
        return regex.test(String(rVal));
      default:
        return false;
    }
  }

  private getRowValue(row: Record<string, any>, colName: string): any {
    if (row[colName] !== undefined) return row[colName];
    // Try to match column if it has aliases/prefixes (e.g. "Employee.salary" or "e.salary")
    const matchKey = Object.keys(row).find(key => key.endsWith(`.${colName}`));
    if (matchKey) return row[matchKey];
    return undefined;
  }

  private calculateAggregate(rows: any[], func: string, colName: string): number | null {
    if (rows.length === 0) return func === 'count' ? 0 : null;

    if (func === 'count') {
      if (colName === '*') return rows.length;
      return rows.filter(r => this.getRowValue(r, colName) !== null && this.getRowValue(r, colName) !== undefined).length;
    }

    // Filter out nulls/undefined for calculations
    const numericVals = rows
      .map(r => Number(this.getRowValue(r, colName)))
      .filter(v => !isNaN(v) && v !== null && v !== undefined);

    if (numericVals.length === 0) return null;

    switch (func) {
      case 'sum':
        return numericVals.reduce((sum, v) => sum + v, 0);
      case 'avg':
        const sum = numericVals.reduce((sum, v) => sum + v, 0);
        return Math.round((sum / numericVals.length) * 100) / 100;
      case 'min':
        return Math.min(...numericVals);
      case 'max':
        return Math.max(...numericVals);
      default:
        return null;
    }
  }
}

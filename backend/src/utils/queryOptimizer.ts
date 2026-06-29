import { getMockDb, allQuery } from '../db/dbInit.js';

export interface OptimizationResult {
  originalSql: string;
  optimizedSql: string;
  optimizationScore: number;
  suggestions: string[];
  explainPlan: string;
  detectedIssues: string[];
  recommendedIndexes: string[];
}

export async function optimizeQuery(sql: string, schemaId: string): Promise<OptimizationResult> {
  const cleanSql = sql.trim();
  const upperSql = cleanSql.toUpperCase();
  const suggestions: string[] = [];
  const detectedIssues: string[] = [];
  const recommendedIndexes: string[] = [];
  let score = 100;
  let optimizedSql = cleanSql;

  // 1. Check for SELECT *
  if (upperSql.includes('SELECT *') || upperSql.includes('SELECT  *')) {
    score -= 15;
    detectedIssues.push('SELECT_STAR');
    suggestions.push(
      "Replace 'SELECT *' with explicit columns. Fetching all columns increases network payload, skips coverage indices, and increases memory usage."
    );
    // Simple rewrite select columns based on schema
    if (schemaId === 'hr') {
      optimizedSql = cleanSql.replace(/SELECT\s+\*/i, 'SELECT employee_id, first_name, last_name, salary');
    } else if (schemaId === 'ecommerce') {
      optimizedSql = cleanSql.replace(/SELECT\s+\*/i, 'SELECT order_id, customer_id, total_amount, order_date');
    } else if (schemaId === 'university') {
      optimizedSql = cleanSql.replace(/SELECT\s+\*/i, 'SELECT student_id, name, cgpa, major');
    }
  }

  // 2. Check for missing WHERE index/limit
  if (upperSql.includes('SELECT') && !upperSql.includes('WHERE') && !upperSql.includes('LIMIT')) {
    score -= 10;
    detectedIssues.push('UNBOUNDED_SELECT');
    suggestions.push(
      "Unbounded query detected. Add a LIMIT clause or a WHERE filter to prevent scanning the entire database table as it grows."
    );
    if (!upperSql.includes('LIMIT')) {
      optimizedSql = optimizedSql.replace(/;?$/, ' LIMIT 50;');
    }
  }

  // 3. Check for leading wildcards
  if (upperSql.includes("LIKE '%")) {
    score -= 15;
    detectedIssues.push('LEADING_WILDCARD');
    suggestions.push(
      "Leading wildcard search (LIKE '%value%') prevents indexes from being utilized. Consider using full-text search indexes or trailing-only wildcards (LIKE 'value%') if suitable."
    );
  }

  // 4. Check for Join index optimization
  if (upperSql.includes('JOIN') && !upperSql.includes('USING') && !upperSql.includes('ON')) {
    score -= 15;
    detectedIssues.push('MISSING_JOIN_CONDITION');
    suggestions.push(
      "Implicit or cartesian join detected. Always specify explicit JOIN criteria (ON or USING) to prevent expensive cross products."
    );
  } else if (upperSql.includes('JOIN')) {
    suggestions.push(
      "Database indexes check: Ensure foreign key columns (e.g. department_id, customer_id, student_id) are indexed to speed up JOIN lookups."
    );
    recommendedIndexes.push('Index join keys used in ON clauses, such as *_id foreign key columns.');
  }

  if (/\bWHERE\b/i.test(cleanSql)) {
    const whereColumnMatches = Array.from(cleanSql.matchAll(/\bWHERE\s+([`"\[]?\w+[`"\]]?)\s*(=|>|<|LIKE|IN)\b/gi));
    whereColumnMatches.forEach(match => {
      const col = match[1].replace(/[`"\[\]]/g, '');
      recommendedIndexes.push(`Consider an index on filter column '${col}' if this query runs often.`);
    });
  }

  if (/\bORDER\s+BY\b/i.test(cleanSql)) {
    const orderMatch = cleanSql.match(/\bORDER\s+BY\s+([`"\[]?\w+[`"\]]?)/i);
    if (orderMatch) {
      const col = orderMatch[1].replace(/[`"\[\]]/g, '');
      recommendedIndexes.push(`Consider an index on sort column '${col}' for large result sets.`);
    }
  }

  const repeatedCondition = cleanSql.match(/\bWHERE\b(.+?)(?:GROUP\s+BY|ORDER\s+BY|LIMIT|;|$)/i)?.[1] || '';
  const conditions = repeatedCondition.split(/\bAND\b/i).map(c => c.trim().toUpperCase()).filter(Boolean);
  if (conditions.length !== new Set(conditions).size) {
    score -= 8;
    detectedIssues.push('REDUNDANT_CONDITIONS');
    suggestions.push('Redundant WHERE conditions detected. Remove duplicated predicates to simplify planning and maintenance.');
  }

  // 5. Fetch SQLite EXPLAIN query plan
  let explainPlan = "EXPLAIN PLAN NOT AVAILABLE FOR THIS STATEMENT.";
  if (upperSql.startsWith('SELECT')) {
    const mockDb = getMockDb();
    try {
      const explainSql = `EXPLAIN QUERY PLAN ${cleanSql}`;
      const planRows = await allQuery(mockDb, explainSql);
      if (planRows && planRows.length > 0) {
        explainPlan = planRows
          .map((row: any) => `[ID: ${row.id}] Parent: ${row.parent} - Detail: ${row.detail}`)
          .join('\n');
        if (/SCAN/i.test(explainPlan) && !/USING INDEX/i.test(explainPlan)) {
          score -= 12;
          detectedIssues.push('FULL_TABLE_SCAN');
          suggestions.push('SQLite EXPLAIN indicates a table scan. Add selective WHERE filters and indexes on filter/join columns where practical.');
        }
      }
    } catch (e: any) {
      explainPlan = `Explain Plan failed: ${e.message}\nEnsure statement is structured correctly.`;
    } finally {
      mockDb.close();
    }
  }

  return {
    originalSql: cleanSql,
    optimizedSql,
    optimizationScore: Math.max(score, 45),
    suggestions,
    explainPlan,
    detectedIssues: Array.from(new Set(detectedIssues)),
    recommendedIndexes: Array.from(new Set(recommendedIndexes))
  };
}

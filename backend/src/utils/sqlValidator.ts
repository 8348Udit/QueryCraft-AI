export interface SQLValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  formattedSql: string;
  detectedOperation?: string;
  missingClauses: string[];
  errorExplanation: string;
}

export function validateAndFormatSQL(sql: string): SQLValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const cleanSql = sql.trim();
  
  if (!cleanSql) {
    return {
      isValid: false,
      errors: ['SQL query cannot be empty.'],
      warnings: [],
      formattedSql: '',
      missingClauses: [],
      errorExplanation: 'Enter a SQL statement before validating.'
    };
  }

  // 1. Bracket Matching Check
  const stack: number[] = [];
  for (let i = 0; i < cleanSql.length; i++) {
    if (cleanSql[i] === '(') {
      stack.push(i);
    } else if (cleanSql[i] === ')') {
      if (stack.length === 0) {
        errors.push(`Mismatched bracket: Close parenthesis ')' at position ${i} has no matching open parenthesis.`);
      } else {
        stack.pop();
      }
    }
  }
  if (stack.length > 0) {
    errors.push(`Mismatched bracket: Open parenthesis '(' at position ${stack[stack.length - 1]} is never closed.`);
  }

  // 2. Open Quotes Check
  let inSingleQuote = false;
  let inDoubleQuote = false;
  for (let i = 0; i < cleanSql.length; i++) {
    if (cleanSql[i] === "'" && !inDoubleQuote) {
      inSingleQuote = !inSingleQuote;
    } else if (cleanSql[i] === '"' && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote;
    }
  }
  if (inSingleQuote) {
    errors.push("Mismatched quote: Open single quote (') has not been closed.");
  }
  if (inDoubleQuote) {
    errors.push("Mismatched quote: Open double quote (\") has not been closed.");
  }

  // 3. Clause Checks (Regex-based syntax checks)
  const upperSql = cleanSql.toUpperCase();
  const words = upperSql.split(/\s+/);
  const detectedOperation = words[0]?.replace(/[^A-Z]/g, '') || 'UNKNOWN';
  const missingClauses: string[] = [];

  if (!['SELECT', 'WITH', 'INSERT', 'UPDATE', 'DELETE', 'DROP', 'ALTER', 'TRUNCATE', 'CREATE'].includes(detectedOperation)) {
    errors.push(`Invalid query: '${detectedOperation || cleanSql.split(/\s+/)[0]}' is not a recognized SQL command for this workspace.`);
  }

  if (words.includes('SELECT')) {
    if (!words.includes('FROM')) {
      errors.push("Missing clause: SELECT queries require a 'FROM' statement specifying the target table.");
      missingClauses.push('FROM');
    }
  }

  if (words.includes('INSERT')) {
    if (!words.includes('INTO')) {
      errors.push("Missing clause: INSERT queries require an 'INTO' target table.");
      missingClauses.push('INTO');
    }
    if (!words.includes('VALUES') && !words.includes('SELECT')) {
      warnings.push("INSERT statement has no VALUES or SELECT source; confirm how rows will be inserted.");
      missingClauses.push('VALUES');
    }
  }

  if (words.includes('UPDATE')) {
    if (!words.includes('SET')) {
      errors.push("Missing clause: UPDATE queries require a 'SET' statement specifying values to modify.");
      missingClauses.push('SET');
    }
  }

  if (words.includes('DELETE') && !words.includes('FROM')) {
    errors.push("Missing clause: DELETE queries require a 'FROM' target table.");
    missingClauses.push('FROM');
  }

  // JOIN without ON check
  if (upperSql.includes('JOIN')) {
    if (!upperSql.includes(' ON ') && !upperSql.includes(' USING ') && !upperSql.includes(' NATURAL ')) {
      errors.push("Missing clause: JOIN clauses require an join condition ('ON' or 'USING') to execute.");
      missingClauses.push('ON');
    }
  }

  if (/WHERE\s*(GROUP BY|ORDER BY|HAVING|LIMIT|;|$)/i.test(cleanSql)) {
    errors.push('Invalid query: WHERE clause is present but no condition was provided.');
  }

  if (/GROUP\s+BY\s*(HAVING|ORDER BY|LIMIT|;|$)/i.test(cleanSql)) {
    errors.push('Invalid query: GROUP BY clause is present but no grouping column was provided.');
  }

  // Dangerous execution warning
  if (words.includes('DELETE') && !words.includes('WHERE')) {
    warnings.push("High Risk: DELETE statement contains no WHERE clause; running this will erase all rows in the table.");
  }
  if (words.includes('UPDATE') && !words.includes('WHERE')) {
    warnings.push("High Risk: UPDATE statement contains no WHERE clause; running this will overwrite data in all rows.");
  }

  // 4. SQL Prettification
  let formattedSql = cleanSql;
  const keywords = [
    'select', 'from', 'where', 'join', 'on', 'group by', 'having', 'order by', 'limit', 
    'insert', 'into', 'values', 'update', 'set', 'delete', 'with', 'as', 'over', 'partition by'
  ];

  // Capitalize SQL Keywords cleanly
  keywords.forEach(kw => {
    const regex = new RegExp(`\\b${kw}\\b`, 'gi');
    formattedSql = formattedSql.replace(regex, (match) => match.toUpperCase());
  });

  // Beautify spaces before clauses
  const formatKeywords = ['FROM', 'WHERE', 'JOIN', 'LEFT JOIN', 'INNER JOIN', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT', 'SET', 'VALUES'];
  formatKeywords.forEach(kw => {
    const regex = new RegExp(`\\s+${kw}\\b`, 'g');
    formattedSql = formattedSql.replace(regex, `\n${kw}`);
  });

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    formattedSql,
    detectedOperation,
    missingClauses: Array.from(new Set(missingClauses)),
    errorExplanation: errors.length
      ? 'Fix the listed syntax or clause issues before execution. The validator checks structure, missing clauses, joins, quotes, and common high-risk patterns.'
      : 'SQL structure looks valid based on local syntax and safety checks.'
  };
}

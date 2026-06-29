import type { SchemaTemplate, Table, Column } from '../db/schemaTemplates';

export interface GeneratedQuery {
  sql: string;
  description: string;
  confidence: number;
  isAlternative?: boolean;
  operationType?: string;
  tablesUsed?: string[];
  columnsUsed?: string[];
  intentSummary?: string;
  ambiguityNotes?: string[];
}

// Synonyms mapping for schema-matching
const SYNONYMS: Record<string, string[]> = {
  // New HR tables (lowercase)
  employees: ['employee', 'employees', 'staff', 'member', 'members', 'people', 'worker', 'workers', 'first_name', 'last_name'],
  departments: ['department', 'departments', 'depts', 'dept', 'divisions', 'division', 'department_name'],
  locations: ['location', 'locations', 'office', 'site', 'building', 'address', 'city', 'street_address'],
  jobs: ['job', 'jobs', 'title', 'role', 'roles', 'work', 'job_title'],
  regions: ['region', 'regions', 'area', 'areas', 'territory', 'region_name'],
  countries: ['country', 'countries', 'nation', 'nations', 'state', 'country_name'],
  dependents: ['dependent', 'dependents', 'child', 'children', 'family', 'relatives', 'relationship'],
  
  // Original HR keys
  Employee: ['employee', 'employees', 'staff', 'member', 'members', 'people', 'worker', 'workers'],
  Department: ['department', 'departments', 'depts', 'dept', 'divisions', 'division'],
  salary: ['salary', 'salaries', 'pay', 'earnings', 'compensation', 'income'],
  department: ['department', 'dept', 'division'],
  hire_date: ['hire date', 'hired', 'joined date', 'joined'],
  manager_id: ['manager', 'boss', 'supervisor'],
  budget: ['budget', 'budgets', 'funds', 'allowance'],
  location: ['location', 'office', 'site', 'building'],

  // E-commerce
  Customers: ['customer', 'customers', 'client', 'clients', 'user', 'users', 'buyer', 'buyers'],
  Orders: ['order', 'orders', 'purchases', 'transactions'],
  OrderItems: ['order item', 'order items', 'items', 'purchased items'],
  Products: ['product', 'products', 'item', 'items', 'goods', 'stock item'],
  customer_id: ['customer id', 'customer', 'customerid'],
  order_id: ['order id', 'order', 'orderid'],
  product_id: ['product id', 'product', 'productid'],
  order_date: ['date', 'order date', 'purchased date', 'ordered date'],
  total_amount: ['total amount', 'total', 'bill', 'amount', 'cost'],
  quantity: ['quantity', 'qty', 'units', 'amount of items', 'count of items'],
  price: ['price', 'cost', 'rate', 'mrp'],
  stock: ['stock', 'available', 'inventory', 'quantity in stock'],
  category: ['category', 'type', 'genre', 'classification'],

  // University
  Students: ['student', 'students', 'pupil', 'pupils', 'undergrad', 'undergrads'],
  Courses: ['course', 'courses', 'subject', 'subjects', 'class', 'classes'],
  Enrollments: ['enrollment', 'enrollments', 'registration', 'registrations'],
  student_id: ['student id', 'student', 'roll number', 'rollno'],
  course_id: ['course id', 'course', 'coursecode'],
  cgpa: ['cgpa', 'gpa', 'grade point', 'marks', 'score'],
  major: ['major', 'stream', 'branch', 'specialization', 'department'],
  enrollment_year: ['enrollment year', 'year', 'joined year', 'batch'],
  title: ['title', 'name', 'course name'],
  credits: ['credits', 'hours', 'points'],
  grade: ['grade', 'marks', 'score']
};

// Helper: Check if token matches list of synonyms
function matchesSynonym(token: string, targetName: string): boolean {
  const tok = token.toLowerCase();
  const tgt = targetName.toLowerCase();
  if (tok === tgt) return true;
  
  // Plural/singular matching heuristic (e.g. employee -> employees, job -> jobs)
  if (tgt.startsWith(tok) && tok.length > 3) return true;
  if (tok.startsWith(tgt) && tgt.length > 3) return true;
  
  const synonyms = SYNONYMS[targetName] || SYNONYMS[tgt];
  if (!synonyms) return false;
  return synonyms.some(syn => syn.toLowerCase() === tok || 
                             tok.includes(syn.toLowerCase()));
}

// Local translation compiler (Rule-based)
export function localTranslate(prompt: string, schema: SchemaTemplate): GeneratedQuery[] {
  const cleanPrompt = prompt.trim().replace(/[?.!]/g, '');
  const lowerPrompt = cleanPrompt.toLowerCase();
  const tokens = lowerPrompt.split(/\s+/);

  // 1. Identify primary and joined tables
  const matchedTables: Table[] = [];
  schema.tables.forEach(table => {
    // Check if table name or its synonyms are in prompt
    const matchesTable = tokens.some(token => matchesSynonym(token, table.name)) ||
                         lowerPrompt.includes(table.name.toLowerCase());
    if (matchesTable) {
      matchedTables.push(table);
    }
  });

  // Default to first table if none detected
  if (matchedTables.length === 0) {
    matchedTables.push(schema.tables[0]);
  }

  if (
    schema.id === 'hr' &&
    (lowerPrompt.includes('salary') || lowerPrompt.includes('salaries')) &&
    matchedTables.every(table => table.name !== 'employees')
  ) {
    const employeesTable = schema.tables.find(table => table.name === 'employees');
    if (employeesTable) {
      matchedTables.unshift(employeesTable);
    }
  }

  const primaryTable = matchedTables[0];
  const secondaryTables = matchedTables.slice(1).filter(table => table.name !== primaryTable.name);

  // 2. Identify operation
  let operation: 'SELECT' | 'UPDATE' | 'DELETE' | 'INSERT' = 'SELECT';
  if (tokens.some(t => ['increase', 'decrease', 'update', 'change', 'set', 'raise'].includes(t))) {
    operation = 'UPDATE';
  } else if (tokens.some(t => ['delete', 'remove', 'clear', 'wipe', 'dismiss'].includes(t))) {
    operation = 'DELETE';
  } else if (tokens.some(t => ['add', 'insert', 'new', 'register', 'create'].includes(t))) {
    operation = 'INSERT';
  }

  // 3. Match columns in prompt
  const matchedColumns: Array<{ col: Column; table: Table }> = [];
  schema.tables.forEach(table => {
    // Only check columns for matched tables to avoid false positive mapping
    if (matchedTables.some(t => t.name === table.name)) {
      table.columns.forEach(col => {
        const matchesCol = tokens.some(token => matchesSynonym(token, col.name)) ||
                           lowerPrompt.includes(col.name.toLowerCase().replace('_', ' '));
        if (matchesCol) {
          matchedColumns.push({ col, table });
        }
      });
    }
  });

  // 4. Parse aggregations
  let aggregateFunc: string | null = null;
  let aggregateCol: string | null = null;

  if (lowerPrompt.includes('average') || lowerPrompt.includes('avg')) {
    aggregateFunc = 'AVG';
  } else if (lowerPrompt.includes('total') || lowerPrompt.includes('sum of')) {
    aggregateFunc = 'SUM';
  } else if (lowerPrompt.includes('highest') || lowerPrompt.includes('maximum') || lowerPrompt.includes('max')) {
    // Could be sorting + limit 1, or MAX()
    if (lowerPrompt.includes('average') || lowerPrompt.includes('total')) {
      // ignore
    } else {
      aggregateFunc = 'MAX';
    }
  } else if (lowerPrompt.includes('lowest') || lowerPrompt.includes('minimum') || lowerPrompt.includes('min')) {
    aggregateFunc = 'MIN';
  } else if (lowerPrompt.includes('number of') || lowerPrompt.includes('how many') || lowerPrompt.includes('count')) {
    aggregateFunc = 'COUNT';
    aggregateCol = '*';
  }

  if (aggregateFunc && aggregateFunc !== 'COUNT') {
    // Find numeric column to aggregate
    const numCol = matchedColumns.find(c => ['INT', 'DECIMAL(10,2)', 'DECIMAL(12,2)', 'FLOAT'].includes(c.col.type.toUpperCase()));
    if (schema.id === 'hr' && (lowerPrompt.includes('salary') || lowerPrompt.includes('salaries'))) {
      aggregateCol = 'salary';
    } else if (numCol) {
      aggregateCol = numCol.col.name;
    } else {
      // Guess based on schema
      if (schema.id === 'hr') aggregateCol = 'salary';
      else if (schema.id === 'ecommerce') aggregateCol = 'total_amount';
      else if (schema.id === 'university') aggregateCol = 'cgpa';
    }
  }

  // 5. Parse Filters (WHERE clause)
  const filters: string[] = [];
  
  // Numerical filters: salary > 50000, etc.
  // Match patterns like "greater than 50000", "> 50000", "exceeds 50000"
  const valMatch = lowerPrompt.match(/(?:greater than|more than|exceeds|above|>|over)\s*(?:rs\.?|₹|\$)?\s*([0-9,]+)/i);
  if (valMatch) {
    const val = valMatch[1].replace(/,/g, '');
    const numCol = matchedColumns.find(c => ['INT', 'DECIMAL(10,2)', 'DECIMAL(12,2)', 'FLOAT'].includes(c.col.type.toUpperCase()));
    const colName = schema.id === 'hr' && (lowerPrompt.includes('salary') || lowerPrompt.includes('salaries'))
      ? 'salary'
      : (numCol ? numCol.col.name : (schema.id === 'university' ? 'cgpa' : 'total_amount'));
    filters.push(`${colName} > ${val}`);
  }

  const valMatchLess = lowerPrompt.match(/(?:less than|less then|lower than|under|below|<)\s*(?:rs\.?|₹|\$)?\s*([0-9,]+)/i);
  if (valMatchLess) {
    const val = valMatchLess[1].replace(/,/g, '');
    const numCol = matchedColumns.find(c => ['INT', 'DECIMAL(10,2)', 'DECIMAL(12,2)', 'FLOAT'].includes(c.col.type.toUpperCase()));
    const colName = schema.id === 'hr' && (lowerPrompt.includes('salary') || lowerPrompt.includes('salaries'))
      ? 'salary'
      : (numCol ? numCol.col.name : (schema.id === 'university' ? 'cgpa' : 'total_amount'));
    filters.push(`${colName} < ${val}`);
  }

  // Text filters: department = 'IT', city = 'Mumbai', etc.
  // Look for quotes or specific nouns
  schema.tables.forEach(table => {
    if (matchedTables.some(t => t.name === table.name)) {
      table.columns.forEach(col => {
        // Handle department matches
        if (col.name === 'department' || col.name === 'dept_name') {
          const depts = ['IT', 'HR', 'Finance', 'Marketing'];
          depts.forEach(d => {
            if (lowerPrompt.includes(d.toLowerCase())) {
              filters.push(`${col.name} = '${d}'`);
            }
          });
        }
        // Handle city matches
        if (col.name === 'city') {
          const cities = ['Mumbai', 'Delhi', 'Bengaluru', 'Kolkata', 'Chennai'];
          cities.forEach(c => {
            if (lowerPrompt.includes(c.toLowerCase())) {
              filters.push(`${col.name} = '${c}'`);
            }
          });
        }
        // Handle course matches
        if (col.name === 'course_id' || col.name === 'title') {
          if (lowerPrompt.includes('database systems') || lowerPrompt.includes('cs202')) {
            filters.push(col.name === 'course_id' ? `course_id = 'CS202'` : `title = 'Database Systems'`);
          } else if (lowerPrompt.includes('programming') || lowerPrompt.includes('cs101')) {
            filters.push(col.name === 'course_id' ? `course_id = 'CS101'` : `title = 'Intro to Programming'`);
          }
        }
      });
    }
  });

  // Support for wildcard searches: name starting with 'A'
  const startLetterMatch = lowerPrompt.match(/starting with\s+['"]?([a-zA-Z])['"]?/i) || 
                           lowerPrompt.match(/starts with\s+['"]?([a-zA-Z])['"]?/i);
  if (startLetterMatch) {
    const letter = startLetterMatch[1];
    const nameCol = matchedColumns.find(c => c.col.name.includes('name'));
    const colName = nameCol ? nameCol.col.name : 'name';
    filters.push(`${colName} LIKE '${letter}%'`);
  }

  // NULL checker
  if (lowerPrompt.includes('no manager') || lowerPrompt.includes('without manager') || lowerPrompt.includes('manager is null')) {
    filters.push(`manager_id IS NULL`);
  }

  // 6. Sorting (ORDER BY) & Limits (LIMIT)
  let orderByClause = '';
  let limitClause = '';

  const limitMatch = lowerPrompt.match(/top\s*(\d+)/i) || lowerPrompt.match(/limit\s*(\d+)/i);
  if (limitMatch) {
    limitClause = ` LIMIT ${limitMatch[1]}`;
  }

  // Identify sort column based on words
  let sortCol = '';
  if (lowerPrompt.includes('salary') || lowerPrompt.includes('salaries')) {
    sortCol = 'salary';
  } else if (lowerPrompt.includes('cgpa') || lowerPrompt.includes('gpa')) {
    sortCol = 'cgpa';
  } else if (lowerPrompt.includes('date') || lowerPrompt.includes('recent')) {
    sortCol = schema.id === 'hr' ? 'hire_date' : (schema.id === 'ecommerce' ? 'order_date' : '');
  } else if (lowerPrompt.includes('total') || lowerPrompt.includes('price')) {
    sortCol = schema.id === 'ecommerce' ? 'total_amount' : 'price';
  }

  if (sortCol) {
    const isDesc = lowerPrompt.includes('highest') || lowerPrompt.includes('top') || 
                   lowerPrompt.includes('maximum') || lowerPrompt.includes('descending') || 
                   lowerPrompt.includes('most') || lowerPrompt.includes('recent');
    orderByClause = ` ORDER BY ${sortCol} ${isDesc ? 'DESC' : 'ASC'}`;
  } else if (limitMatch) {
    // If limit but no specific column, fallback to primary key or cgpa/salary
    const defaultSort = schema.id === 'hr' ? 'salary' : (schema.id === 'university' ? 'cgpa' : 'total_amount');
    orderByClause = ` ORDER BY ${defaultSort} DESC`;
  }

  // 7. Compose Queries
  const queries: GeneratedQuery[] = [];

  if (
    operation === 'SELECT' &&
    schema.id === 'hr' &&
    (lowerPrompt.includes('salary') || lowerPrompt.includes('salaries')) &&
    (lowerPrompt.includes('less than') || lowerPrompt.includes('less then') || lowerPrompt.includes('lower than') || lowerPrompt.includes('under') || lowerPrompt.includes('below') || lowerPrompt.includes('<'))
  ) {
    const lessThanMatch = lowerPrompt.match(/(?:less than|less then|lower than|under|below|<)\s*(?:rs\.?|₹|\$)?\s*([0-9,]+)/i);
    if (lessThanMatch) {
      const threshold = lessThanMatch[1].replace(/,/g, '');
      queries.push({
        sql: `SELECT employee_id, first_name, last_name, salary
FROM employees
WHERE salary < ${threshold}
ORDER BY salary ASC;`,
        description: `Finds employees whose salary is less than ${threshold}.`,
        confidence: 0.98,
        tablesUsed: ['employees'],
        columnsUsed: ['employee_id', 'first_name', 'last_name', 'salary']
      });
    }
  }

  if (operation === 'SELECT') {
    // Handle joins
    let joinClause = '';
    let fromClause = primaryTable.name;

    // Check if we need to join
    if (secondaryTables.length > 0) {
      // Find foreign key relations
      const tablesToJoin = [primaryTable, ...secondaryTables];
      
      if (schema.id === 'university') {
        const hasStudents = tablesToJoin.some(t => t.name === 'Students');
        const hasEnrollments = tablesToJoin.some(t => t.name === 'Enrollments');
        const hasCourses = tablesToJoin.some(t => t.name === 'Courses');

        if (hasStudents && hasCourses) {
          fromClause = 'Students s';
          joinClause = ` JOIN Enrollments e ON s.student_id = e.student_id JOIN Courses c ON e.course_id = c.course_id`;
          
          // Map filters to aliases
          filters.forEach((f, idx) => {
            if (f.startsWith('course_id') || f.startsWith('title')) {
              filters[idx] = `c.${f}`;
            } else if (f.startsWith('student_id') || f.startsWith('name') || f.startsWith('cgpa')) {
              filters[idx] = `s.${f}`;
            }
          });
        } else if (hasStudents && hasEnrollments) {
          fromClause = 'Students s';
          joinClause = ` JOIN Enrollments e ON s.student_id = e.student_id`;
        }
      } else if (schema.id === 'ecommerce') {
        const hasCustomers = tablesToJoin.some(t => t.name === 'Customers');
        const hasOrders = tablesToJoin.some(t => t.name === 'Orders');

        if (hasCustomers && hasOrders) {
          fromClause = 'Customers c';
          joinClause = ` JOIN Orders o ON c.customer_id = o.customer_id`;
          filters.forEach((f, idx) => {
            if (f.startsWith('customer_id') || f.startsWith('name')) filters[idx] = `c.${f}`;
            if (f.startsWith('order_id') || f.startsWith('total_amount')) filters[idx] = `o.${f}`;
          });
        }
      } else if (schema.id === 'hr') {
        const hasEmp = tablesToJoin.some(t => t.name === 'employees');
        const hasDept = tablesToJoin.some(t => t.name === 'departments');
        if (hasEmp && hasDept) {
          fromClause = 'employees e';
          joinClause = ` JOIN departments d ON e.department_id = d.department_id`;
          filters.forEach((f, idx) => {
            if (f.startsWith('department_id')) filters[idx] = `e.${f}`;
            if (f.startsWith('salary')) filters[idx] = `e.${f}`;
          });
          if (orderByClause.includes('ORDER BY salary')) orderByClause = orderByClause.replace('ORDER BY salary', 'ORDER BY e.salary');
        }
      }
    }

    const wantsEmployeeName = schema.id === 'hr' &&
      matchedTables.some(table => table.name === 'employees') &&
      /\b(employee|employees|name|names)\b/i.test(lowerPrompt);
    let selectPart = aggregateFunc
      ? `${aggregateFunc}(${aggregateCol})`
      : (wantsEmployeeName ? 'employee_id, first_name, last_name, salary' : '*');
    if (fromClause === 'employees e' && joinClause && !aggregateFunc) {
      selectPart = wantsEmployeeName
        ? 'e.employee_id, e.first_name, e.last_name, e.salary, d.department_name'
        : 'e.employee_id, e.first_name, e.last_name, e.email, e.phone_number, e.hire_date, e.job_id, e.salary, e.manager_id, e.department_id, d.department_name, d.location_id';
    }
    const wherePart = filters.length > 0 ? ` WHERE ${filters.join(' AND ')}` : '';
    
    const sql = `SELECT ${selectPart} FROM ${fromClause}${joinClause}${wherePart}${orderByClause}${limitClause};`;
    
    queries.push({
      sql,
      description: `Retrieves ${aggregateFunc ? `${aggregateFunc.toLowerCase()} of ${aggregateCol}` : 'records'} from ${primaryTable.name}${secondaryTables.length > 0 ? ` joined with ${secondaryTables.map(t => t.name).join(', ')}` : ''}${filters.length > 0 ? ` filtered by ${filters.join(' and ')}` : ''}${orderByClause ? ` sorted by ${sortCol}` : ''}.`,
      confidence: 0.95
    });

    // Option 2: Selective column SELECT as alternative
    if (!aggregateFunc && selectPart === '*') {
      const targetCols = primaryTable.columns.slice(0, 3).map(c => c.name).join(', ');
      const altSql = `SELECT ${targetCols} FROM ${fromClause}${joinClause}${wherePart}${orderByClause}${limitClause};`;
      queries.push({
        sql: altSql,
        description: `Alternative selective query showing only key attributes (${targetCols}) instead of all columns.`,
        confidence: 0.8,
        isAlternative: true
      });
    }

  } else if (operation === 'UPDATE') {
    // Format UPDATE Employee SET Salary = Salary * 1.10 WHERE Department = 'IT';
    const tableName = primaryTable.name;
    let setStatement = '';
    
    if (lowerPrompt.includes('salary')) {
      const pctMatch = lowerPrompt.match(/by\s*(\d+)%/i);
      if (pctMatch) {
        const pct = 1 + parseInt(pctMatch[1], 10) / 100;
        setStatement = `SET salary = salary * ${pct.toFixed(2)}`;
      } else {
        setStatement = `SET salary = salary + 5000`; // Default bump
      }
    } else if (lowerPrompt.includes('cgpa')) {
      setStatement = `SET cgpa = cgpa + 0.5`;
    } else {
      // Default placeholder
      const firstModCol = primaryTable.columns.find(c => !c.isPrimaryKey && c.name !== 'name');
      setStatement = `SET ${firstModCol ? firstModCol.name : 'salary'} = 50000`;
    }

    const wherePart = filters.length > 0 ? ` WHERE ${filters.join(' AND ')}` : '';
    const sql = `UPDATE ${tableName} ${setStatement}${wherePart};`;

    queries.push({
      sql,
      description: `Modifies records in ${tableName} updating field attributes${wherePart ? ` for records matching ${filters.join(' and ')}` : ' for all rows'}.`,
      confidence: 0.9
    });

    // Provide warning alternative if WHERE is missing
    if (filters.length === 0) {
      queries.push({
        sql: `UPDATE ${tableName} ${setStatement} WHERE id = 1;`,
        description: `Safer alternative updating only a specific record to avoid modifying the entire table.`,
        confidence: 0.7,
        isAlternative: true
      });
    }

  } else if (operation === 'DELETE') {
    // DELETE FROM Employee WHERE ID = 5;
    const tableName = primaryTable.name;
    const wherePart = filters.length > 0 ? ` WHERE ${filters.join(' AND ')}` : '';
    const sql = `DELETE FROM ${tableName}${wherePart};`;

    queries.push({
      sql,
      description: `Removes records from ${tableName}${wherePart ? ` matching criteria ${filters.join(' and ')}` : ' (all records)'}.`,
      confidence: 0.95
    });

  } else if (operation === 'INSERT') {
    // INSERT INTO Students (student_id, name, cgpa, major, enrollment_year) VALUES (202502, 'Preeti Verma', 8.5, 'Computer Science', 2025);
    const tableName = primaryTable.name;
    let cols: string[] = [];
    let vals: string[] = [];

    if (tableName === 'Employee') {
      cols = ['id', 'name', 'department', 'salary', 'hire_date'];
      vals = ['8', "'Aisha Khan'", "'IT'", '68000.00', "'2026-06-22'"];
    } else if (tableName === 'Students') {
      cols = ['student_id', 'name', 'cgpa', 'major', 'enrollment_year'];
      vals = ['202502', "'Kabir Malik'", '8.4', "'Computer Science'", '2025'];
    } else if (tableName === 'Customers') {
      cols = ['customer_id', 'name', 'email', 'city'];
      vals = ['106', "'Zayan Ali'", "'zayan@example.com'", "'Delhi'"];
    } else {
      cols = primaryTable.columns.map(c => c.name);
      vals = primaryTable.columns.map(c => c.type.includes('INT') ? '999' : "'Sample'");
    }

    const sql = `INSERT INTO ${tableName} (${cols.join(', ')}) VALUES (${vals.join(', ')});`;
    queries.push({
      sql,
      description: `Adds a new record to the ${tableName} table with custom values.`,
      confidence: 0.85
    });
  }

  return queries;
}

// Direct browser API call to Gemini model for advanced SQL translation
export async function geminiTranslate(
  prompt: string,
  schema: SchemaTemplate,
  apiKey: string
): Promise<GeneratedQuery[]> {
  try {
    const schemaContext = JSON.stringify(schema, null, 2);
    
    const systemPrompt = `You are a professional database administrator and SQL expert.
Your job is to translate the user's natural language request into correct SQL queries targeting the provided database schema structure.

Active Database Schema Template:
${schemaContext}

Instructions:
1. Generate up to 2 variations of valid SQL queries (standard SQL) that solve the user's request.
2. Return a JSON array matching exactly this TypeScript interface:
interface GeminiSqlResponse {
  queries: Array<{
    sql: string;
    description: string;
    confidence: number; // between 0.0 and 1.0
  }>
}
3. The response MUST be a raw JSON array containing queries, no markdown code block wraps (\`\`\`json), just the plain JSON content.
4. Output valid, executable SQL that works on standard engines (MySQL, PostgreSQL, or SQLite). Use single quotes for text values.`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: systemPrompt },
                { text: `User natural language prompt: "${prompt}"` }
              ]
            }
          ],
          generationConfig: {
            responseMimeType: 'application/json'
          }
        })
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Gemini API Error (${response.status}): ${errorText}`);
    }

    const data = await response.json();
    const responseText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    
    if (!responseText) {
      throw new Error("No response text returned from Gemini API.");
    }

    const jsonResult = JSON.parse(responseText.trim());
    
    if (jsonResult && Array.isArray(jsonResult.queries)) {
      return jsonResult.queries.map((q: any, idx: number) => ({
        sql: q.sql,
        description: q.description || 'Generated by Gemini AI Model.',
        confidence: q.confidence || 0.9,
        isAlternative: idx > 0
      }));
    }

    throw new Error("Invalid response format from AI model");
  } catch (e: any) {
    console.error("Gemini compilation failed, using local translator fallback:", e);
    // Fallback to local
    return localTranslate(prompt, schema);
  }
}

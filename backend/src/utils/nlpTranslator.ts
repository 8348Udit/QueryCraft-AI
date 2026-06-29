export interface Column {
  name: string;
  type: string;
  isPrimaryKey: boolean;
  isNullable: boolean;
  defaultValue?: string;
}

export interface ForeignKey {
  column: string;
  referencedTable: string;
  referencedColumn: string;
}

export interface Table {
  name: string;
  columns: Column[];
  foreignKeys?: ForeignKey[];
}

export interface SchemaTemplate {
  id: string;
  name: string;
  description: string;
  tables: Table[];
  seedData?: Record<string, Array<Record<string, any>>>;
}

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

export interface PromptProcessingResult {
  cleanedPrompt: string;
  intent: string;
  operationType: string;
  isAmbiguous: boolean;
  ambiguityNotes: string[];
  conversationalContext: string[];
  mappedTables: string[];
  mappedColumns: string[];
  relationships: Array<{
    fromTable: string;
    fromColumn: string;
    toTable: string;
    toColumn: string;
  }>;
}

// Synonyms mapping for schema-matching
const SYNONYMS: Record<string, string[]> = {
  employees: ['employee', 'employees', 'staff', 'member', 'members', 'people', 'worker', 'workers', 'first_name', 'last_name'],
  departments: ['department', 'departments', 'depts', 'dept', 'divisions', 'division', 'department_name'],
  locations: ['location', 'locations', 'office', 'site', 'building', 'address', 'city', 'street_address'],
  jobs: ['job', 'jobs', 'title', 'role', 'roles', 'work', 'job_title'],
  regions: ['region', 'regions', 'area', 'areas', 'territory', 'region_name'],
  countries: ['country', 'countries', 'nation', 'nations', 'state', 'country_name'],
  dependents: ['dependent', 'dependents', 'child', 'children', 'family', 'relatives', 'relationship'],
  Employee: ['employee', 'employees', 'staff', 'member', 'members', 'people', 'worker', 'workers'],
  Department: ['department', 'departments', 'depts', 'dept', 'divisions', 'division'],
  salary: ['salary', 'salaries', 'pay', 'earnings', 'compensation', 'income'],
  department: ['department', 'dept', 'division'],
  hire_date: ['hire date', 'hired', 'joined date', 'joined'],
  manager_id: ['manager', 'boss', 'supervisor'],
  budget: ['budget', 'budgets', 'funds', 'allowance'],
  location: ['location', 'office', 'site', 'building'],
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

function matchesSynonym(token: string, targetName: string): boolean {
  const tok = token.toLowerCase();
  const tgt = targetName.toLowerCase();
  if (tok === tgt) return true;
  if (tgt.startsWith(tok) && tok.length > 3) return true;
  if (tok.startsWith(tgt) && tgt.length > 3) return true;
  
  const synonyms = SYNONYMS[targetName] || SYNONYMS[tgt];
  if (!synonyms) return false;
  return synonyms.some(syn => syn.toLowerCase() === tok || tok.includes(syn.toLowerCase()));
}

function formatForEngine(sql: string, engine: string): string {
  const eng = engine.toLowerCase();
  if (eng === 'mysql') {
    let formatted = sql;
    // Wrap common table names in backticks
    formatted = formatted.replace(/\b(employees|departments|locations|jobs|countries|regions|dependents|Customers|Orders|OrderItems|Products|Students|Courses|Enrollments)\b/g, '`$1`');
    return formatted;
  }
  if (eng === 'postgres' || eng === 'postgresql') {
    let formatted = sql;
    // Wrap common table names in double quotes
    formatted = formatted.replace(/\b(employees|departments|locations|jobs|countries|regions|dependents|Customers|Orders|OrderItems|Products|Students|Courses|Enrollments)\b/g, '"$1"');
    return formatted;
  }
  return sql; // SQLite / Standard
}

function detectOperation(lowerPrompt: string, tokens: string[]): 'SELECT' | 'UPDATE' | 'DELETE' | 'INSERT' {
  if (tokens.some(t => ['increase', 'decrease', 'update', 'change', 'set', 'raise'].includes(t))) {
    return 'UPDATE';
  }
  if (tokens.some(t => ['delete', 'remove', 'clear', 'wipe', 'dismiss'].includes(t))) {
    return 'DELETE';
  }
  if (tokens.some(t => ['add', 'insert', 'new', 'register', 'create'].includes(t))) {
    return 'INSERT';
  }
  if (lowerPrompt.includes('show') || lowerPrompt.includes('list') || lowerPrompt.includes('find')) {
    return 'SELECT';
  }
  return 'SELECT';
}

export function analyzePrompt(prompt: string, schema: SchemaTemplate): PromptProcessingResult {
  const cleanedPrompt = prompt.trim().replace(/\s+/g, ' ').replace(/[?!]+$/g, '');
  const lowerPrompt = cleanedPrompt.toLowerCase();
  const tokens = lowerPrompt.split(/\s+/).filter(Boolean);
  const operationType = detectOperation(lowerPrompt, tokens);

  const mappedTables = schema.tables
    .filter(table => tokens.some(token => matchesSynonym(token, table.name)) || lowerPrompt.includes(table.name.toLowerCase()))
    .map(table => table.name);

  const mappedColumns: string[] = [];
  schema.tables.forEach(table => {
    table.columns.forEach(col => {
      if (tokens.some(token => matchesSynonym(token, col.name)) || lowerPrompt.includes(col.name.toLowerCase().replace(/_/g, ' '))) {
        mappedColumns.push(`${table.name}.${col.name}`);
      }
    });
  });

  const relationships = schema.tables.flatMap(table =>
    (table.foreignKeys || []).map(fk => ({
      fromTable: table.name,
      fromColumn: fk.column,
      toTable: fk.referencedTable,
      toColumn: fk.referencedColumn
    }))
  );

  const ambiguityNotes: string[] = [];
  if (mappedTables.length === 0) ambiguityNotes.push('No table was named directly; the generator selected the closest schema table.');
  if (mappedColumns.length === 0 && operationType === 'SELECT') ambiguityNotes.push('No specific columns were requested; alternatives include key columns and all columns.');
  if ((operationType === 'UPDATE' || operationType === 'DELETE') && !/\b(where|for|with|having|greater than|less than|under|above|=|>|<)\b/i.test(lowerPrompt)) {
    ambiguityNotes.push(`${operationType} request has no clear filter condition and may affect many rows.`);
  }
  if (mappedTables.length > 1) ambiguityNotes.push('Multiple tables were detected; join alternatives may be appropriate.');

  const conversationalContext = [];
  if (/\b(it|them|those|that|previous|same)\b/i.test(lowerPrompt)) {
    conversationalContext.push('Prompt appears conversational and may refer to a previous query or selected result.');
  }

  const intent = `${operationType} ${mappedColumns.length ? 'specific columns' : 'records'} from ${mappedTables.length ? mappedTables.join(', ') : schema.tables[0]?.name}`;

  return {
    cleanedPrompt,
    intent,
    operationType,
    isAmbiguous: ambiguityNotes.length > 0 || conversationalContext.length > 0,
    ambiguityNotes,
    conversationalContext,
    mappedTables,
    mappedColumns,
    relationships
  };
}

function annotateQuery(query: GeneratedQuery, promptAnalysis: PromptProcessingResult): GeneratedQuery {
  const upperSql = query.sql.toUpperCase();
  const operationType = upperSql.match(/^\s*(WITH|SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE)/)?.[1] || promptAnalysis.operationType;
  return {
    ...query,
    operationType: operationType === 'WITH' ? 'SELECT' : operationType,
    tablesUsed: promptAnalysis.mappedTables,
    columnsUsed: promptAnalysis.mappedColumns,
    intentSummary: promptAnalysis.intent,
    ambiguityNotes: promptAnalysis.ambiguityNotes
  };
}

export function localTranslate(prompt: string, schema: SchemaTemplate, dbEngine: string = 'sqlite'): GeneratedQuery[] {
  const cleanPrompt = prompt.trim().replace(/[?.!]/g, '');
  const lowerPrompt = cleanPrompt.toLowerCase();
  const tokens = lowerPrompt.split(/\s+/);
  const promptAnalysis = analyzePrompt(prompt, schema);

  // 1. Identify primary and joined tables
  const matchedTables: Table[] = [];
  schema.tables.forEach(table => {
    const matchesTable = tokens.some(token => matchesSynonym(token, table.name)) ||
                         lowerPrompt.includes(table.name.toLowerCase());
    if (matchesTable) {
      matchedTables.push(table);
    }
  });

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
  let operation = detectOperation(lowerPrompt, tokens);

  // 3. Match columns in prompt
  const matchedColumns: Array<{ col: Column; table: Table }> = [];
  schema.tables.forEach(table => {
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

  const queries: GeneratedQuery[] = [];

  // ==========================================
  // CASE A: CTE (Common Table Expression) Parsing
  // ==========================================
  const isCtePrompt = lowerPrompt.includes('with ') || lowerPrompt.includes('common table') || lowerPrompt.includes('cte');
  if (operation === 'SELECT' && isCtePrompt) {
    if (schema.id === 'hr') {
      queries.push({
        sql: `WITH HighPaidEmployees AS (\n  SELECT * FROM employees WHERE salary > 10000\n)\nSELECT e.employee_id, e.first_name, e.last_name, d.department_name \nFROM HighPaidEmployees e\nJOIN departments d ON e.department_id = d.department_id;`,
        description: 'CTE Query extracting high earning employees as a temporary result set and joining them with department names.',
        confidence: 0.95
      });
      queries.push({
        sql: `WITH JobSalaryStats AS (\n  SELECT job_id, AVG(salary) as avg_sal FROM employees GROUP BY job_id\n)\nSELECT e.first_name, e.last_name, e.salary, s.avg_sal\nFROM employees e\nJOIN JobSalaryStats s ON e.job_id = s.job_id\nWHERE e.salary > s.avg_sal;`,
        description: 'Alternative CTE calculating department average statistics first, then selecting employees who earn more than their job average.',
        confidence: 0.85,
        isAlternative: true
      });
    }
  }

  // ==========================================
  // CASE B: Window Functions Parsing
  // ==========================================
  const isWindowPrompt = lowerPrompt.includes('rank') || lowerPrompt.includes('running') || lowerPrompt.includes('row number') || lowerPrompt.includes('cumulative');
  if (queries.length === 0 && operation === 'SELECT' && isWindowPrompt) {
    if (schema.id === 'hr') {
      if (lowerPrompt.includes('rank')) {
        queries.push({
          sql: `SELECT employee_id, first_name, last_name, salary, \n       RANK() OVER (ORDER BY salary DESC) as salary_rank \nFROM employees;`,
          description: 'Window function ranking employees from highest to lowest salary.',
          confidence: 0.95
        });
        queries.push({
          sql: `SELECT employee_id, first_name, last_name, department_id, salary, \n       DENSE_RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) as dept_salary_rank \nFROM employees;`,
          description: 'Alternative partitioned window ranking employees relative to their specific departments.',
          confidence: 0.85,
          isAlternative: true
        });
      } else if (lowerPrompt.includes('running') || lowerPrompt.includes('cumulative')) {
        queries.push({
          sql: `SELECT employee_id, first_name, last_name, salary, \n       SUM(salary) OVER (ORDER BY hire_date ROWS UNBOUNDED PRECEDING) as running_total \nFROM employees;`,
          description: 'Window function calculating cumulative salary totals ordered by employee hire dates.',
          confidence: 0.95
        });
      }
    }
  }

  // ==========================================
  // CASE C: Nested Subqueries & Average Comparisons
  // ==========================================
  const isSubqueryPrompt = lowerPrompt.includes('average') && (lowerPrompt.includes('more than') || lowerPrompt.includes('above') || lowerPrompt.includes('greater than') || lowerPrompt.includes('higher than'));
  if (queries.length === 0 && operation === 'SELECT' && isSubqueryPrompt && matchedTables.some(t => t.name === 'employees' || t.name === 'Students' || t.name === 'Products')) {
    if (schema.id === 'hr') {
      queries.push({
        sql: `SELECT employee_id, first_name, last_name, salary \nFROM employees \nWHERE salary > (SELECT AVG(salary) FROM employees);`,
        description: 'Nested subquery filtering employees who earn above the company-wide average salary.',
        confidence: 0.95
      });
      queries.push({
        sql: `SELECT e.employee_id, e.first_name, e.last_name, e.salary, d.department_name \nFROM employees e\nJOIN departments d ON e.department_id = d.department_id\nWHERE e.salary > (SELECT AVG(salary) FROM employees WHERE department_id = e.department_id);`,
        description: 'Correlated subquery finding employees who earn more than the average salary of their specific department.',
        confidence: 0.88,
        isAlternative: true
      });
    } else if (schema.id === 'university') {
      queries.push({
        sql: `SELECT student_id, name, cgpa \nFROM Students \nWHERE cgpa > (SELECT AVG(cgpa) FROM Students);`,
        description: 'Nested subquery selecting students with a CGPA exceeding the class average.',
        confidence: 0.95
      });
    }
  }

  // ==========================================
  // CASE D: GROUP BY and HAVING Parsing
  // ==========================================
  const isGroupPrompt = lowerPrompt.includes('group by') || lowerPrompt.includes('each') || lowerPrompt.includes('per ') || lowerPrompt.includes('by ');
  if (queries.length === 0 && operation === 'SELECT' && isGroupPrompt) {
    if (schema.id === 'hr') {
      const hasHaving = lowerPrompt.includes('having') || lowerPrompt.includes('greater than') || lowerPrompt.includes('more than') || lowerPrompt.includes('above');
      if (hasHaving) {
        queries.push({
          sql: `SELECT department_id, COUNT(*) as employee_count, AVG(salary) as average_salary \nFROM employees \nGROUP BY department_id \nHAVING COUNT(*) > 5;`,
          description: 'Aggregated GROUP BY query with HAVING clause filtering departments with more than 5 workers.',
          confidence: 0.95
        });
        queries.push({
          sql: `SELECT job_id, AVG(salary) as avg_sal \nFROM employees \nGROUP BY job_id \nHAVING avg_sal > 8000;`,
          description: 'Alternative group query finding jobs where the average salary exceeds 8,000.',
          confidence: 0.85,
          isAlternative: true
        });
      } else {
        queries.push({
          sql: `SELECT department_id, COUNT(*) as employee_count, AVG(salary) as avg_sal \nFROM employees \nGROUP BY department_id;`,
          description: 'Aggregate query calculating count and average salary grouped by department IDs.',
          confidence: 0.95
        });
      }
    }
  }

  if (
    queries.length === 0 &&
    operation === 'SELECT' &&
    schema.id === 'hr' &&
    (lowerPrompt.includes('salary') || lowerPrompt.includes('salaries')) &&
    (lowerPrompt.includes('highest') || lowerPrompt.includes('top') || lowerPrompt.includes('maximum') || /\bnth\b/i.test(lowerPrompt))
  ) {
    const nthMatch =
      lowerPrompt.match(/\b(\d+)(?:st|nd|rd|th)?\s+highest\b/i) ||
      lowerPrompt.match(/\btop\s+(\d+)\b/i);

    if (nthMatch && !lowerPrompt.includes('top')) {
      const offset = Math.max(Number(nthMatch[1]) - 1, 0);
      queries.push({
        sql: `SELECT employee_id, first_name, last_name, salary
FROM employees
ORDER BY salary DESC
LIMIT 1 OFFSET ${offset};`,
        description: `Finds the ${nthMatch[1]} highest salary in the employees table.`,
        confidence: 0.98
      });
    } else if (nthMatch) {
      queries.push({
        sql: `SELECT employee_id, first_name, last_name, salary
FROM employees
ORDER BY salary DESC
LIMIT ${Number(nthMatch[1])};`,
        description: `Returns the top ${nthMatch[1]} employees by salary.`,
        confidence: 0.98
      });
    } else {
      queries.push({
        sql: `SELECT employee_id, first_name, last_name, salary,
       DENSE_RANK() OVER (ORDER BY salary DESC) AS salary_rank
FROM employees
ORDER BY salary DESC;`,
        description: 'Ranks employees by salary so you can identify the nth highest salary.',
        confidence: 0.94
      });
    }
  }

  if (
    queries.length === 0 &&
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

  // ==========================================
  // Standard fallback local translation rules (SELECT, UPDATE, INSERT, DELETE)
  // ==========================================
  if (queries.length === 0) {
    let aggregateFunc: string | null = null;
    let aggregateCol: string | null = null;

    if (lowerPrompt.includes('average') || lowerPrompt.includes('avg')) {
      aggregateFunc = 'AVG';
    } else if (lowerPrompt.includes('total') || lowerPrompt.includes('sum of')) {
      aggregateFunc = 'SUM';
    } else if (lowerPrompt.includes('highest') || lowerPrompt.includes('maximum') || lowerPrompt.includes('max')) {
      if (!(lowerPrompt.includes('average') || lowerPrompt.includes('total'))) {
        aggregateFunc = 'MAX';
      }
    } else if (lowerPrompt.includes('lowest') || lowerPrompt.includes('minimum') || lowerPrompt.includes('min')) {
      aggregateFunc = 'MIN';
    } else if (lowerPrompt.includes('number of') || lowerPrompt.includes('how many') || lowerPrompt.includes('count')) {
      aggregateFunc = 'COUNT';
      aggregateCol = '*';
    }

    if (aggregateFunc && aggregateFunc !== 'COUNT') {
      const numCol = matchedColumns.find(c => ['INT', 'DECIMAL', 'FLOAT'].some(t => c.col.type.toUpperCase().includes(t)));
      if (schema.id === 'hr' && (lowerPrompt.includes('salary') || lowerPrompt.includes('salaries'))) {
        aggregateCol = 'salary';
      } else if (numCol) {
        aggregateCol = numCol.col.name;
      } else {
        if (schema.id === 'hr') aggregateCol = 'salary';
        else if (schema.id === 'ecommerce') aggregateCol = 'total_amount';
        else if (schema.id === 'university') aggregateCol = 'cgpa';
      }
    }

    const filters: string[] = [];
    
    const valMatch = lowerPrompt.match(/(?:greater than|more than|exceeds|above|>|over)\s*(?:rs\.?|₹|\$)?\s*([0-9,]+)/i);
    if (valMatch) {
      const val = valMatch[1].replace(/,/g, '');
      const numCol = matchedColumns.find(c => ['INT', 'DECIMAL', 'FLOAT'].some(t => c.col.type.toUpperCase().includes(t)));
      const colName = schema.id === 'hr' && (lowerPrompt.includes('salary') || lowerPrompt.includes('salaries'))
        ? 'salary'
        : (numCol ? numCol.col.name : (schema.id === 'university' ? 'cgpa' : 'total_amount'));
      filters.push(`${colName} > ${val}`);
    }

    const valMatchLess = lowerPrompt.match(/(?:less than|less then|lower than|under|below|<)\s*(?:rs\.?|₹|\$)?\s*([0-9,]+)/i);
    if (valMatchLess) {
      const val = valMatchLess[1].replace(/,/g, '');
      const numCol = matchedColumns.find(c => ['INT', 'DECIMAL', 'FLOAT'].some(t => c.col.type.toUpperCase().includes(t)));
      const colName = schema.id === 'hr' && (lowerPrompt.includes('salary') || lowerPrompt.includes('salaries'))
        ? 'salary'
        : (numCol ? numCol.col.name : (schema.id === 'university' ? 'cgpa' : 'total_amount'));
      filters.push(`${colName} < ${val}`);
    }

    schema.tables.forEach(table => {
      if (matchedTables.some(t => t.name === table.name)) {
        table.columns.forEach(col => {
          if (col.name === 'department' || col.name === 'dept_name' || col.name === 'department_id') {
            const depts = ['IT', 'HR', 'Finance', 'Marketing'];
            depts.forEach((d, idx) => {
              if (lowerPrompt.includes(d.toLowerCase())) {
                if (col.name === 'department_id') {
                  filters.push(`department_id = ${idx === 0 ? 6 : idx === 1 ? 4 : idx === 2 ? 10 : 2}`);
                } else {
                  filters.push(`${col.name} = '${d}'`);
                }
              }
            });
          }
          if (col.name === 'city') {
            const cities = ['Mumbai', 'Delhi', 'Bengaluru', 'Kolkata', 'Chennai'];
            cities.forEach(c => {
              if (lowerPrompt.includes(c.toLowerCase())) {
                filters.push(`${col.name} = '${c}'`);
              }
            });
          }
        });
      }
    });

    let orderByClause = '';
    let limitClause = '';

    const limitMatch = lowerPrompt.match(/top\s*(\d+)/i) || lowerPrompt.match(/limit\s*(\d+)/i);
    if (limitMatch) {
      limitClause = ` LIMIT ${limitMatch[1]}`;
    }

    let sortCol = '';
    if (lowerPrompt.includes('salary') || lowerPrompt.includes('salaries')) {
      sortCol = 'salary';
    } else if (lowerPrompt.includes('cgpa') || lowerPrompt.includes('gpa')) {
      sortCol = 'cgpa';
    } else if (lowerPrompt.includes('date') || lowerPrompt.includes('recent')) {
      sortCol = schema.id === 'hr' ? 'hire_date' : (schema.id === 'ecommerce' ? 'order_date' : '');
    }

    if (sortCol) {
      const isDesc = lowerPrompt.includes('highest') || lowerPrompt.includes('top') || 
                     lowerPrompt.includes('maximum') || lowerPrompt.includes('descending') || 
                     lowerPrompt.includes('most') || lowerPrompt.includes('recent');
      orderByClause = ` ORDER BY ${sortCol} ${isDesc ? 'DESC' : 'ASC'}`;
    }

    if (operation === 'SELECT') {
      let joinClause = '';
      let fromClause = primaryTable.name;

      if (secondaryTables.length > 0) {
        const tablesToJoin = [primaryTable, ...secondaryTables];
        if (schema.id === 'hr') {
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
      
      queries.push({
        sql: `SELECT ${selectPart} FROM ${fromClause}${joinClause}${wherePart}${orderByClause}${limitClause};`,
        description: `Retrieves data matching criteria from the ${primaryTable.name} schema.`,
        confidence: 0.95
      });

      if (!aggregateFunc && selectPart === '*') {
        const targetCols = primaryTable.columns.slice(0, 3).map(c => c.name).join(', ');
        queries.push({
          sql: `SELECT ${targetCols} FROM ${fromClause}${joinClause}${wherePart}${orderByClause}${limitClause};`,
          description: `Alternative query layout retrieving key columns (${targetCols}) instead of SELECT *.`,
          confidence: 0.8,
          isAlternative: true
        });
      }

    } else if (operation === 'UPDATE') {
      const tableName = primaryTable.name;
      let setStatement = 'SET salary = salary * 1.10';
      if (lowerPrompt.includes('cgpa')) setStatement = 'SET cgpa = cgpa + 0.5';

      const wherePart = filters.length > 0 ? ` WHERE ${filters.join(' AND ')}` : '';
      queries.push({
        sql: `UPDATE ${tableName} ${setStatement}${wherePart};`,
        description: `Modifies records in ${tableName} updating key metrics.`,
        confidence: 0.90
      });
    } else if (operation === 'DELETE') {
      const tableName = primaryTable.name;
      const wherePart = filters.length > 0 ? ` WHERE ${filters.join(' AND ')}` : '';
      queries.push({
        sql: `DELETE FROM ${tableName}${wherePart};`,
        description: `Removes records from the ${tableName} table.`,
        confidence: 0.95
      });
    } else if (operation === 'INSERT') {
      queries.push({
        sql: `INSERT INTO ${primaryTable.name} (${primaryTable.columns.slice(0, 3).map(c => c.name).join(', ')}) \nVALUES (${primaryTable.columns.slice(0, 3).map(c => c.type.includes('INT') ? '101' : "'New Record'").join(', ')});`,
        description: `Adds a new record to the ${primaryTable.name} table.`,
        confidence: 0.85
      });
    }
  }

  // Apply engine formatting (backticks, quotes) for each generated query
  const translated = queries.map(q => annotateQuery({
    ...q,
    sql: formatForEngine(q.sql, dbEngine)
  }, promptAnalysis));

  // Sort queries by confidence scores
  return translated.sort((a, b) => b.confidence - a.confidence);
}

export async function geminiTranslate(
  prompt: string,
  schema: SchemaTemplate,
  apiKey: string,
  dbEngine: string = 'sqlite'
): Promise<GeneratedQuery[]> {
  try {
    const schemaContext = JSON.stringify(schema, null, 2);
    const systemPrompt = `You are a professional database administrator and SQL expert.
Your job is to translate the user's natural language request into correct SQL queries targeting the provided database schema structure.
Include aggregates, subqueries, CTEs, or window functions where relevant.

Target Database Engine Dialect: ${dbEngine.toUpperCase()}
Ensure the generated SQL uses appropriate quotation delimiters and functions matching the target dialect (e.g. MySQL backticks, Postgres double quotes, or standard SQLite syntax).

Active Database Schema Template:
${schemaContext}

Instructions:
1. Generate up to 3 variations of valid SQL queries that solve the user's request.
2. Return a JSON array matching exactly this TypeScript interface:
interface GeminiSqlResponse {
  queries: Array<{
    sql: string;
    description: string;
    confidence: number;
  }>
}
3. The response MUST be a raw JSON array containing queries, no markdown code block wraps (\"\"\`json), just the plain JSON content.
4. Output valid, executable SQL that works on the target engine. Use single quotes for text values.`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
          generationConfig: { responseMimeType: 'application/json' }
        })
      }
    );

    if (!response.ok) throw new Error(`Gemini API Error`);

    const data = await response.json() as any;
    const responseText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!responseText) throw new Error("No response");

    const jsonResult = JSON.parse(responseText.trim());
    if (jsonResult && Array.isArray(jsonResult.queries)) {
      const promptAnalysis = analyzePrompt(prompt, schema);
      return jsonResult.queries.map((q: any, idx: number) => annotateQuery({
        sql: q.sql,
        description: q.description || 'Generated by Gemini AI.',
        confidence: q.confidence || (1 - idx * 0.1),
        isAlternative: idx > 0
      }, promptAnalysis)).sort((a: any, b: any) => b.confidence - a.confidence);
    }
    throw new Error("Invalid format");
  } catch (e: any) {
    return localTranslate(prompt, schema, dbEngine);
  }
}

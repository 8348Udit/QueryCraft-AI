import sqlite3 from 'sqlite3';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { log, logError } from '../utils/logger.js';

dotenv.config();

const dbPath = path.resolve(process.env.DB_PATH || './data/system.db');
const mockDbPath = path.resolve(process.env.MOCK_DB_PATH || './data/mock_execution.db');
const schemaTemplatesPath = path.resolve('../frontend/src/db/schemaTemplates.ts');

export function getSystemDb(): sqlite3.Database {
  return new sqlite3.Database(dbPath);
}

export function getMockDb(): sqlite3.Database {
  return new sqlite3.Database(mockDbPath);
}

// Helper to run query as a Promise
export function runQuery(db: sqlite3.Database, sql: string, params: any[] = []): Promise<void> {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve();
    });
  });
}

// Helper to query all as a Promise
export function allQuery<T = any>(db: sqlite3.Database, sql: string, params: any[] = []): Promise<T[]> {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows as T[]);
    });
  });
}

// Helper to query single row as a Promise
export function getQuery<T = any>(db: sqlite3.Database, sql: string, params: any[] = []): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row as T | undefined);
    });
  });
}

export async function initializeDatabases() {
  // Ensure data directories exist
  const systemDir = path.dirname(dbPath);
  if (!fs.existsSync(systemDir)) {
    fs.mkdirSync(systemDir, { recursive: true });
  }

  const mockDir = path.dirname(mockDbPath);
  if (!fs.existsSync(mockDir)) {
    fs.mkdirSync(mockDir, { recursive: true });
  }

  const sysDb = getSystemDb();
  const mockDb = getMockDb();

  try {
    // 1. Initialize system database
    await runQuery(sysDb, 'PRAGMA foreign_keys = ON');

    await runQuery(sysDb, `
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT DEFAULT 'Viewer',
        is_verified INTEGER DEFAULT 0,
        verification_token TEXT,
        reset_token TEXT,
        reset_token_expiry INTEGER,
        two_factor_secret TEXT,
        two_factor_enabled INTEGER DEFAULT 0,
        failed_login_attempts INTEGER DEFAULT 0,
        lockout_until INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await runQuery(sysDb, `
      CREATE TABLE IF NOT EXISTS sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        token_hash TEXT NOT NULL,
        device_info TEXT,
        ip_address TEXT,
        last_active INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    await runQuery(sysDb, `
      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        username TEXT,
        role TEXT,
        action TEXT NOT NULL,
        generated_sql TEXT,
        executed_sql TEXT,
        execution_status TEXT,
        rows_affected INTEGER,
        execution_time_ms INTEGER,
        ip_address TEXT,
        device_info TEXT,
        risk_level TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await runQuery(sysDb, `
      CREATE TABLE IF NOT EXISTS approval_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        request_id TEXT UNIQUE NOT NULL,
        user_id INTEGER NOT NULL,
        username TEXT NOT NULL,
        email TEXT NOT NULL,
        role TEXT NOT NULL,
        prompt TEXT,
        generated_sql TEXT NOT NULL,
        database_name TEXT,
        affected_tables TEXT,
        estimated_rows INTEGER DEFAULT 0,
        risk_level TEXT,
        status TEXT DEFAULT 'Pending',
        approved_by TEXT,
        approved_at DATETIME,
        rejected_by TEXT,
        rejected_at DATETIME,
        rejection_reason TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        client_ip TEXT,
        device_info TEXT,
        execution_result TEXT,
        execution_time INTEGER,
        rows_modified INTEGER DEFAULT 0,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // Seed default users if empty
    const usersCount = await getQuery<{ count: number }>(sysDb, 'SELECT COUNT(*) as count FROM users');
    if (usersCount && usersCount.count === 0) {
      log('database', 'Seeding default system users.');
      const defaultUsers = [
        { username: 'superadmin', email: 'superadmin@querycraft.ai', password: 'SuperAdmin123!', role: 'Super Admin' },
        { username: 'admin', email: 'admin@querycraft.ai', password: 'Admin123!', role: 'Admin' },
        { username: 'dbmanager', email: 'dbmanager@querycraft.ai', password: 'DbManager123!', role: 'Database Manager' },
        { username: 'analyst', email: 'analyst@querycraft.ai', password: 'Analyst123!', role: 'Analyst' },
        { username: 'viewer', email: 'viewer@querycraft.ai', password: 'Viewer123!', role: 'Viewer' }
      ];

      for (const u of defaultUsers) {
        const hash = await bcrypt.hash(u.password, 10);
        await runQuery(sysDb, 
          'INSERT INTO users (username, email, password_hash, role, is_verified) VALUES (?, ?, ?, ?, 1)',
          [u.username, u.email, hash, u.role]
        );
      }
      log('database', 'System users seeded successfully.');
    }

    // 2. Initialize mock database
    log('database', 'Initializing mock execution database schemas.');
    
    // Schema creation helper
    const createMockSchemas = async () => {
      // --- HR Database ---
      await runQuery(mockDb, 'DROP TABLE IF EXISTS dependents');
      await runQuery(mockDb, 'DROP TABLE IF EXISTS employees');
      await runQuery(mockDb, 'DROP TABLE IF EXISTS departments');
      await runQuery(mockDb, 'DROP TABLE IF EXISTS locations');
      await runQuery(mockDb, 'DROP TABLE IF EXISTS countries');
      await runQuery(mockDb, 'DROP TABLE IF EXISTS regions');
      await runQuery(mockDb, 'DROP TABLE IF EXISTS jobs');

      await runQuery(mockDb, `
        CREATE TABLE regions (
          region_id INTEGER PRIMARY KEY AUTOINCREMENT,
          region_name VARCHAR(25)
        )
      `);
      await runQuery(mockDb, `
        CREATE TABLE countries (
          country_id CHAR(2) PRIMARY KEY,
          country_name VARCHAR(40),
          region_id INTEGER NOT NULL,
          FOREIGN KEY (region_id) REFERENCES regions(region_id)
        )
      `);
      await runQuery(mockDb, `
        CREATE TABLE locations (
          location_id INTEGER PRIMARY KEY AUTOINCREMENT,
          street_address VARCHAR(40),
          postal_code VARCHAR(12),
          city VARCHAR(30) NOT NULL,
          state_province VARCHAR(25),
          country_id CHAR(2) NOT NULL,
          FOREIGN KEY (country_id) REFERENCES countries(country_id)
        )
      `);
      await runQuery(mockDb, `
        CREATE TABLE jobs (
          job_id INTEGER PRIMARY KEY AUTOINCREMENT,
          job_title VARCHAR(35) NOT NULL,
          min_salary DECIMAL(8, 2),
          max_salary DECIMAL(8, 2)
        )
      `);
      await runQuery(mockDb, `
        CREATE TABLE departments (
          department_id INTEGER PRIMARY KEY AUTOINCREMENT,
          department_name VARCHAR(30) NOT NULL,
          location_id INTEGER,
          FOREIGN KEY (location_id) REFERENCES locations(location_id)
        )
      `);
      await runQuery(mockDb, `
        CREATE TABLE employees (
          employee_id INTEGER PRIMARY KEY AUTOINCREMENT,
          first_name VARCHAR(20),
          last_name VARCHAR(25) NOT NULL,
          email VARCHAR(100) NOT NULL,
          phone_number VARCHAR(20),
          hire_date DATE NOT NULL,
          job_id INTEGER NOT NULL,
          salary DECIMAL(8, 2) NOT NULL,
          manager_id INTEGER,
          department_id INTEGER,
          FOREIGN KEY (job_id) REFERENCES jobs(job_id),
          FOREIGN KEY (department_id) REFERENCES departments(department_id),
          FOREIGN KEY (manager_id) REFERENCES employees(employee_id)
        )
      `);
      await runQuery(mockDb, `
        CREATE TABLE dependents (
          dependent_id INTEGER PRIMARY KEY AUTOINCREMENT,
          first_name VARCHAR(50) NOT NULL,
          last_name VARCHAR(50) NOT NULL,
          relationship VARCHAR(25) NOT NULL,
          employee_id INTEGER NOT NULL,
          FOREIGN KEY (employee_id) REFERENCES employees(employee_id)
        )
      `);

      // Seed HR Data
      log('database', 'Seeding HR schema.');
      if (!fs.existsSync(schemaTemplatesPath)) {
        throw new Error(`Schema templates not found at ${schemaTemplatesPath}`);
      }

      const hrData = JSON.parse(fs.readFileSync(schemaTemplatesPath, 'utf-8')
        .split('export const SCHEMA_TEMPLATES: SchemaTemplate[] = ')[1]
        .split('];')[0] + ']');
      
      const hrSchema = hrData.find((x: any) => x.id === 'hr');
      if (hrSchema) {
        // Regions
        for (const r of hrSchema.seedData.regions) {
          await runQuery(mockDb, 'INSERT INTO regions (region_id, region_name) VALUES (?, ?)', [r.region_id, r.region_name]);
        }
        // Countries
        for (const c of hrSchema.seedData.countries) {
          await runQuery(mockDb, 'INSERT INTO countries (country_id, country_name, region_id) VALUES (?, ?, ?)', [c.country_id, c.country_name, c.region_id]);
        }
        // Locations
        for (const l of hrSchema.seedData.locations) {
          await runQuery(mockDb, 'INSERT INTO locations (location_id, street_address, postal_code, city, state_province, country_id) VALUES (?, ?, ?, ?, ?, ?)', [l.location_id, l.street_address, l.postal_code, l.city, l.state_province, l.country_id]);
        }
        // Jobs
        for (const j of hrSchema.seedData.jobs) {
          await runQuery(mockDb, 'INSERT INTO jobs (job_id, job_title, min_salary, max_salary) VALUES (?, ?, ?, ?)', [j.job_id, j.job_title, j.min_salary, j.max_salary]);
        }
        // Departments
        for (const d of hrSchema.seedData.departments) {
          await runQuery(mockDb, 'INSERT INTO departments (department_id, department_name, location_id) VALUES (?, ?, ?)', [d.department_id, d.department_name, d.location_id]);
        }
        // Employees
        for (const e of hrSchema.seedData.employees) {
          await runQuery(mockDb, 'INSERT INTO employees (employee_id, first_name, last_name, email, phone_number, hire_date, job_id, salary, manager_id, department_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [e.employee_id, e.first_name, e.last_name, e.email, e.phone_number, e.hire_date, e.job_id, e.salary, e.manager_id, e.department_id]);
        }
        // Dependents
        for (const dep of hrSchema.seedData.dependents) {
          await runQuery(mockDb, 'INSERT INTO dependents (dependent_id, first_name, last_name, relationship, employee_id) VALUES (?, ?, ?, ?, ?)', [dep.dependent_id, dep.first_name, dep.last_name, dep.relationship, dep.employee_id]);
        }
      }

      // --- E-Commerce Database ---
      await runQuery(mockDb, 'DROP TABLE IF EXISTS OrderItems');
      await runQuery(mockDb, 'DROP TABLE IF EXISTS Orders');
      await runQuery(mockDb, 'DROP TABLE IF EXISTS Customers');
      await runQuery(mockDb, 'DROP TABLE IF EXISTS Products');

      await runQuery(mockDb, `
        CREATE TABLE Customers (
          customer_id INTEGER PRIMARY KEY,
          name VARCHAR(100) NOT NULL,
          email VARCHAR(100) NOT NULL,
          city VARCHAR(50) NOT NULL
        )
      `);
      await runQuery(mockDb, `
        CREATE TABLE Orders (
          order_id INTEGER PRIMARY KEY,
          customer_id INTEGER NOT NULL,
          order_date DATE NOT NULL,
          total_amount DECIMAL(10, 2) NOT NULL,
          FOREIGN KEY (customer_id) REFERENCES Customers(customer_id)
        )
      `);
      await runQuery(mockDb, `
        CREATE TABLE Products (
          product_id INTEGER PRIMARY KEY,
          product_name VARCHAR(100) NOT NULL,
          category VARCHAR(50) NOT NULL,
          price DECIMAL(10, 2) NOT NULL,
          stock INTEGER NOT NULL
        )
      `);
      await runQuery(mockDb, `
        CREATE TABLE OrderItems (
          item_id INTEGER PRIMARY KEY,
          order_id INTEGER NOT NULL,
          product_id INTEGER NOT NULL,
          quantity INTEGER NOT NULL,
          price DECIMAL(10, 2) NOT NULL,
          FOREIGN KEY (order_id) REFERENCES Orders(order_id),
          FOREIGN KEY (product_id) REFERENCES Products(product_id)
        )
      `);

      // Seed E-Commerce
      log('database', 'Seeding e-commerce schema.');
      const ecommerceSchema = hrData.find((x: any) => x.id === 'ecommerce');
      if (ecommerceSchema) {
        for (const cu of ecommerceSchema.seedData.Customers) {
          await runQuery(mockDb, 'INSERT INTO Customers (customer_id, name, email, city) VALUES (?, ?, ?, ?)', [cu.customer_id, cu.name, cu.email, cu.city]);
        }
        for (const pr of ecommerceSchema.seedData.Products) {
          await runQuery(mockDb, 'INSERT INTO Products (product_id, product_name, category, price, stock) VALUES (?, ?, ?, ?, ?)', [pr.product_id, pr.product_name, pr.category, pr.price, pr.stock]);
        }
        for (const od of ecommerceSchema.seedData.Orders) {
          await runQuery(mockDb, 'INSERT INTO Orders (order_id, customer_id, order_date, total_amount) VALUES (?, ?, ?, ?)', [od.order_id, od.customer_id, od.order_date, od.total_amount]);
        }
        for (const oi of ecommerceSchema.seedData.OrderItems) {
          await runQuery(mockDb, 'INSERT INTO OrderItems (item_id, order_id, product_id, quantity, price) VALUES (?, ?, ?, ?, ?)', [oi.item_id, oi.order_id, oi.product_id, oi.quantity, oi.price]);
        }
      }

      // --- University Database ---
      await runQuery(mockDb, 'DROP TABLE IF EXISTS Enrollments');
      await runQuery(mockDb, 'DROP TABLE IF EXISTS Courses');
      await runQuery(mockDb, 'DROP TABLE IF EXISTS Students');

      await runQuery(mockDb, `
        CREATE TABLE Students (
          student_id INTEGER PRIMARY KEY,
          name VARCHAR(100) NOT NULL,
          cgpa FLOAT NOT NULL,
          major VARCHAR(50) NOT NULL,
          enrollment_year INTEGER NOT NULL
        )
      `);
      await runQuery(mockDb, `
        CREATE TABLE Courses (
          course_id VARCHAR(10) PRIMARY KEY,
          title VARCHAR(100) NOT NULL,
          credits INTEGER NOT NULL
        )
      `);
      await runQuery(mockDb, `
        CREATE TABLE Enrollments (
          enrollment_id INTEGER PRIMARY KEY,
          student_id INTEGER NOT NULL,
          course_id VARCHAR(10) NOT NULL,
          grade VARCHAR(2),
          FOREIGN KEY (student_id) REFERENCES Students(student_id),
          FOREIGN KEY (course_id) REFERENCES Courses(course_id)
        )
      `);

      // Seed University Data
      log('database', 'Seeding university schema.');
      const universitySchema = hrData.find((x: any) => x.id === 'university');
      if (universitySchema) {
        for (const s of universitySchema.seedData.Students) {
          await runQuery(mockDb, 'INSERT INTO Students (student_id, name, cgpa, major, enrollment_year) VALUES (?, ?, ?, ?, ?)', [s.student_id, s.name, s.cgpa, s.major, s.enrollment_year]);
        }
        for (const c of universitySchema.seedData.Courses) {
          await runQuery(mockDb, 'INSERT INTO Courses (course_id, title, credits) VALUES (?, ?, ?)', [c.course_id, c.title, c.credits]);
        }
        for (const en of universitySchema.seedData.Enrollments) {
          await runQuery(mockDb, 'INSERT INTO Enrollments (enrollment_id, student_id, course_id, grade) VALUES (?, ?, ?, ?)', [en.enrollment_id, en.student_id, en.course_id, en.grade]);
        }
      }
    };

    // Initialize mock database tables
    // To ensure mock data matches standard structure, we drop and seed them
    const tablesCount = await getQuery<{ count: number }>(mockDb, "SELECT COUNT(*) as count FROM sqlite_master WHERE type='table'");
    if (tablesCount && tablesCount.count < 10) {
      await createMockSchemas();
      log('database', 'Mock schemas seeded successfully.');
    }

  } catch (error) {
    logError('Error during database initialization', error);
  } finally {
    sysDb.close();
    mockDb.close();
  }
}

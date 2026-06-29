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
  seedData: Record<string, Array<Record<string, any>>>;
}

export const SCHEMA_TEMPLATES: SchemaTemplate[] = [
  {
  "id": "hr",
  "name": "Company HR Database",
  "description": "Manages employees, jobs, departments, locations, countries, regions, and dependents.",
  "tables": [
    {
      "name": "regions",
      "columns": [
        {
          "name": "region_id",
          "type": "INT (11) AUTO_INCREMENT PRIMARY KEY",
          "isPrimaryKey": true,
          "isNullable": true
        },
        {
          "name": "region_name",
          "type": "VARCHAR (25)",
          "isPrimaryKey": false,
          "isNullable": true
        }
      ],
      "foreignKeys": []
    },
    {
      "name": "countries",
      "columns": [
        {
          "name": "country_id",
          "type": "CHAR (2) PRIMARY KEY",
          "isPrimaryKey": true,
          "isNullable": true
        },
        {
          "name": "country_name",
          "type": "VARCHAR (40)",
          "isPrimaryKey": false,
          "isNullable": true
        },
        {
          "name": "region_id",
          "type": "INT (11)",
          "isPrimaryKey": false,
          "isNullable": false
        }
      ],
      "foreignKeys": [
        {
          "column": "region_id",
          "referencedTable": "regions",
          "referencedColumn": "region_id"
        }
      ]
    },
    {
      "name": "locations",
      "columns": [
        {
          "name": "location_id",
          "type": "INT (11) AUTO_INCREMENT PRIMARY KEY",
          "isPrimaryKey": true,
          "isNullable": true
        },
        {
          "name": "street_address",
          "type": "VARCHAR (40)",
          "isPrimaryKey": false,
          "isNullable": true
        },
        {
          "name": "postal_code",
          "type": "VARCHAR (12)",
          "isPrimaryKey": false,
          "isNullable": true
        },
        {
          "name": "city",
          "type": "VARCHAR (30)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "state_province",
          "type": "VARCHAR (25)",
          "isPrimaryKey": false,
          "isNullable": true
        },
        {
          "name": "country_id",
          "type": "CHAR (2)",
          "isPrimaryKey": false,
          "isNullable": false
        }
      ],
      "foreignKeys": [
        {
          "column": "country_id",
          "referencedTable": "countries",
          "referencedColumn": "country_id"
        }
      ]
    },
    {
      "name": "jobs",
      "columns": [
        {
          "name": "job_id",
          "type": "INT (11) AUTO_INCREMENT PRIMARY KEY",
          "isPrimaryKey": true,
          "isNullable": true
        },
        {
          "name": "job_title",
          "type": "VARCHAR (35)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "min_salary",
          "type": "DECIMAL (8",
          "isPrimaryKey": false,
          "isNullable": true
        },
        {
          "name": "max_salary",
          "type": "DECIMAL (8",
          "isPrimaryKey": false,
          "isNullable": true
        }
      ],
      "foreignKeys": []
    },
    {
      "name": "departments",
      "columns": [
        {
          "name": "department_id",
          "type": "INT (11) AUTO_INCREMENT PRIMARY KEY",
          "isPrimaryKey": true,
          "isNullable": true
        },
        {
          "name": "department_name",
          "type": "VARCHAR (30)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "location_id",
          "type": "INT (11)",
          "isPrimaryKey": false,
          "isNullable": true
        }
      ],
      "foreignKeys": [
        {
          "column": "location_id",
          "referencedTable": "locations",
          "referencedColumn": "location_id"
        }
      ]
    },
    {
      "name": "employees",
      "columns": [
        {
          "name": "employee_id",
          "type": "INT (11) AUTO_INCREMENT PRIMARY KEY",
          "isPrimaryKey": true,
          "isNullable": true
        },
        {
          "name": "first_name",
          "type": "VARCHAR (20)",
          "isPrimaryKey": false,
          "isNullable": true
        },
        {
          "name": "last_name",
          "type": "VARCHAR (25)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "email",
          "type": "VARCHAR (100)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "phone_number",
          "type": "VARCHAR (20)",
          "isPrimaryKey": false,
          "isNullable": true
        },
        {
          "name": "hire_date",
          "type": "DATE",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "job_id",
          "type": "INT (11)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "salary",
          "type": "DECIMAL (8",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "manager_id",
          "type": "INT (11)",
          "isPrimaryKey": false,
          "isNullable": true
        },
        {
          "name": "department_id",
          "type": "INT (11)",
          "isPrimaryKey": false,
          "isNullable": true
        }
      ],
      "foreignKeys": [
        {
          "column": "job_id",
          "referencedTable": "jobs",
          "referencedColumn": "job_id"
        },
        {
          "column": "department_id",
          "referencedTable": "departments",
          "referencedColumn": "department_id"
        },
        {
          "column": "manager_id",
          "referencedTable": "employees",
          "referencedColumn": "employee_id"
        }
      ]
    },
    {
      "name": "dependents",
      "columns": [
        {
          "name": "dependent_id",
          "type": "INT (11) AUTO_INCREMENT PRIMARY KEY",
          "isPrimaryKey": true,
          "isNullable": true
        },
        {
          "name": "first_name",
          "type": "VARCHAR (50)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "last_name",
          "type": "VARCHAR (50)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "relationship",
          "type": "VARCHAR (25)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "employee_id",
          "type": "INT (11)",
          "isPrimaryKey": false,
          "isNullable": false
        }
      ],
      "foreignKeys": [
        {
          "column": "employee_id",
          "referencedTable": "employees",
          "referencedColumn": "employee_id"
        }
      ]
    }
  ],
  "seedData": {
    "regions": [
      {
        "region_id": 1,
        "region_name": "Europe"
      },
      {
        "region_id": 2,
        "region_name": "Americas"
      },
      {
        "region_id": 3,
        "region_name": "Asia"
      },
      {
        "region_id": 4,
        "region_name": "Middle East and Africa"
      }
    ],
    "countries": [
      {
        "country_id": "AR",
        "country_name": "Argentina",
        "region_id": 2
      },
      {
        "country_id": "AU",
        "country_name": "Australia",
        "region_id": 3
      },
      {
        "country_id": "BE",
        "country_name": "Belgium",
        "region_id": 1
      },
      {
        "country_id": "BR",
        "country_name": "Brazil",
        "region_id": 2
      },
      {
        "country_id": "CA",
        "country_name": "Canada",
        "region_id": 2
      },
      {
        "country_id": "CH",
        "country_name": "Switzerland",
        "region_id": 1
      },
      {
        "country_id": "CN",
        "country_name": "China",
        "region_id": 3
      },
      {
        "country_id": "DE",
        "country_name": "Germany",
        "region_id": 1
      },
      {
        "country_id": "DK",
        "country_name": "Denmark",
        "region_id": 1
      },
      {
        "country_id": "EG",
        "country_name": "Egypt",
        "region_id": 4
      },
      {
        "country_id": "FR",
        "country_name": "France",
        "region_id": 1
      },
      {
        "country_id": "HK",
        "country_name": "HongKong",
        "region_id": 3
      },
      {
        "country_id": "IL",
        "country_name": "Israel",
        "region_id": 4
      },
      {
        "country_id": "IN",
        "country_name": "India",
        "region_id": 3
      },
      {
        "country_id": "IT",
        "country_name": "Italy",
        "region_id": 1
      },
      {
        "country_id": "JP",
        "country_name": "Japan",
        "region_id": 3
      },
      {
        "country_id": "KW",
        "country_name": "Kuwait",
        "region_id": 4
      },
      {
        "country_id": "MX",
        "country_name": "Mexico",
        "region_id": 2
      },
      {
        "country_id": "NG",
        "country_name": "Nigeria",
        "region_id": 4
      },
      {
        "country_id": "NL",
        "country_name": "Netherlands",
        "region_id": 1
      },
      {
        "country_id": "SG",
        "country_name": "Singapore",
        "region_id": 3
      },
      {
        "country_id": "UK",
        "country_name": "United Kingdom",
        "region_id": 1
      },
      {
        "country_id": "US",
        "country_name": "United States of America",
        "region_id": 2
      },
      {
        "country_id": "ZM",
        "country_name": "Zambia",
        "region_id": 4
      },
      {
        "country_id": "ZW",
        "country_name": "Zimbabwe",
        "region_id": 4
      }
    ],
    "locations": [
      {
        "location_id": 1400,
        "street_address": "2014 Jabberwocky Rd",
        "postal_code": 26192,
        "city": "Southlake",
        "state_province": "Texas",
        "country_id": "US"
      },
      {
        "location_id": 1500,
        "street_address": "2011 Interiors Blvd",
        "postal_code": 99236,
        "city": "South San Francisco",
        "state_province": "California",
        "country_id": "US"
      },
      {
        "location_id": 1700,
        "street_address": "2004 Charade Rd",
        "postal_code": 98199,
        "city": "Seattle",
        "state_province": "Washington",
        "country_id": "US"
      },
      {
        "location_id": 1800,
        "street_address": "147 Spadina Ave",
        "postal_code": "M5V 2L7",
        "city": "Toronto",
        "state_province": "Ontario",
        "country_id": "CA"
      },
      {
        "location_id": 2400,
        "street_address": "8204 Arthur St",
        "postal_code": null,
        "city": "London",
        "state_province": null,
        "country_id": "UK"
      },
      {
        "location_id": 2500,
        "street_address": "Magdalen Centre, The Oxford Science Park",
        "postal_code": "OX9 9ZB",
        "city": "Oxford",
        "state_province": "Oxford",
        "country_id": "UK"
      },
      {
        "location_id": 2700,
        "street_address": "Schwanthalerstr. 7031",
        "postal_code": 80925,
        "city": "Munich",
        "state_province": "Bavaria",
        "country_id": "DE"
      }
    ],
    "jobs": [
      {
        "job_id": 1,
        "job_title": "Public Accountant",
        "min_salary": 4200,
        "max_salary": 9000
      },
      {
        "job_id": 2,
        "job_title": "Accounting Manager",
        "min_salary": 8200,
        "max_salary": 16000
      },
      {
        "job_id": 3,
        "job_title": "Administration Assistant",
        "min_salary": 3000,
        "max_salary": 6000
      },
      {
        "job_id": 4,
        "job_title": "President",
        "min_salary": 20000,
        "max_salary": 40000
      },
      {
        "job_id": 5,
        "job_title": "Administration Vice President",
        "min_salary": 15000,
        "max_salary": 30000
      },
      {
        "job_id": 6,
        "job_title": "Accountant",
        "min_salary": 4200,
        "max_salary": 9000
      },
      {
        "job_id": 7,
        "job_title": "Finance Manager",
        "min_salary": 8200,
        "max_salary": 16000
      },
      {
        "job_id": 8,
        "job_title": "Human Resources Representative",
        "min_salary": 4000,
        "max_salary": 9000
      },
      {
        "job_id": 9,
        "job_title": "Programmer",
        "min_salary": 4000,
        "max_salary": 10000
      },
      {
        "job_id": 10,
        "job_title": "Marketing Manager",
        "min_salary": 9000,
        "max_salary": 15000
      },
      {
        "job_id": 11,
        "job_title": "Marketing Representative",
        "min_salary": 4000,
        "max_salary": 9000
      },
      {
        "job_id": 12,
        "job_title": "Public Relations Representative",
        "min_salary": 4500,
        "max_salary": 10500
      },
      {
        "job_id": 13,
        "job_title": "Purchasing Clerk",
        "min_salary": 2500,
        "max_salary": 5500
      },
      {
        "job_id": 14,
        "job_title": "Purchasing Manager",
        "min_salary": 8000,
        "max_salary": 15000
      },
      {
        "job_id": 15,
        "job_title": "Sales Manager",
        "min_salary": 10000,
        "max_salary": 20000
      },
      {
        "job_id": 16,
        "job_title": "Sales Representative",
        "min_salary": 6000,
        "max_salary": 12000
      },
      {
        "job_id": 17,
        "job_title": "Shipping Clerk",
        "min_salary": 2500,
        "max_salary": 5500
      },
      {
        "job_id": 18,
        "job_title": "Stock Clerk",
        "min_salary": 2000,
        "max_salary": 5000
      },
      {
        "job_id": 19,
        "job_title": "Stock Manager",
        "min_salary": 5500,
        "max_salary": 8500
      }
    ],
    "departments": [
      {
        "department_id": 1,
        "department_name": "Administration",
        "location_id": 1700
      },
      {
        "department_id": 2,
        "department_name": "Marketing",
        "location_id": 1800
      },
      {
        "department_id": 3,
        "department_name": "Purchasing",
        "location_id": 1700
      },
      {
        "department_id": 4,
        "department_name": "Human Resources",
        "location_id": 2400
      },
      {
        "department_id": 5,
        "department_name": "Shipping",
        "location_id": 1500
      },
      {
        "department_id": 6,
        "department_name": "IT",
        "location_id": 1400
      },
      {
        "department_id": 7,
        "department_name": "Public Relations",
        "location_id": 2700
      },
      {
        "department_id": 8,
        "department_name": "Sales",
        "location_id": 2500
      },
      {
        "department_id": 9,
        "department_name": "Executive",
        "location_id": 1700
      },
      {
        "department_id": 10,
        "department_name": "Finance",
        "location_id": 1700
      },
      {
        "department_id": 11,
        "department_name": "Accounting",
        "location_id": 1700
      }
    ],
    "employees": [
      {
        "employee_id": 100,
        "first_name": "Steven",
        "last_name": "King",
        "email": "steven.king@sqltutorial.org",
        "phone_number": "515.123.4567",
        "hire_date": "1987-06-17",
        "job_id": 4,
        "salary": 24000,
        "manager_id": null,
        "department_id": 9
      },
      {
        "employee_id": 101,
        "first_name": "Neena",
        "last_name": "Kochhar",
        "email": "neena.kochhar@sqltutorial.org",
        "phone_number": "515.123.4568",
        "hire_date": "1989-09-21",
        "job_id": 5,
        "salary": 17000,
        "manager_id": 100,
        "department_id": 9
      },
      {
        "employee_id": 102,
        "first_name": "Lex",
        "last_name": "De Haan",
        "email": "lex.de haan@sqltutorial.org",
        "phone_number": "515.123.4569",
        "hire_date": "1993-01-13",
        "job_id": 5,
        "salary": 17000,
        "manager_id": 100,
        "department_id": 9
      },
      {
        "employee_id": 103,
        "first_name": "Alexander",
        "last_name": "Hunold",
        "email": "alexander.hunold@sqltutorial.org",
        "phone_number": "590.423.4567",
        "hire_date": "1990-01-03",
        "job_id": 9,
        "salary": 9000,
        "manager_id": 102,
        "department_id": 6
      },
      {
        "employee_id": 104,
        "first_name": "Bruce",
        "last_name": "Ernst",
        "email": "bruce.ernst@sqltutorial.org",
        "phone_number": "590.423.4568",
        "hire_date": "1991-05-21",
        "job_id": 9,
        "salary": 6000,
        "manager_id": 103,
        "department_id": 6
      },
      {
        "employee_id": 105,
        "first_name": "David",
        "last_name": "Austin",
        "email": "david.austin@sqltutorial.org",
        "phone_number": "590.423.4569",
        "hire_date": "1997-06-25",
        "job_id": 9,
        "salary": 4800,
        "manager_id": 103,
        "department_id": 6
      },
      {
        "employee_id": 106,
        "first_name": "Valli",
        "last_name": "Pataballa",
        "email": "valli.pataballa@sqltutorial.org",
        "phone_number": "590.423.4560",
        "hire_date": "1998-02-05",
        "job_id": 9,
        "salary": 4800,
        "manager_id": 103,
        "department_id": 6
      },
      {
        "employee_id": 107,
        "first_name": "Diana",
        "last_name": "Lorentz",
        "email": "diana.lorentz@sqltutorial.org",
        "phone_number": "590.423.5567",
        "hire_date": "1999-02-07",
        "job_id": 9,
        "salary": 4200,
        "manager_id": 103,
        "department_id": 6
      },
      {
        "employee_id": 108,
        "first_name": "Nancy",
        "last_name": "Greenberg",
        "email": "nancy.greenberg@sqltutorial.org",
        "phone_number": "515.124.4569",
        "hire_date": "1994-08-17",
        "job_id": 7,
        "salary": 12000,
        "manager_id": 101,
        "department_id": 10
      },
      {
        "employee_id": 109,
        "first_name": "Daniel",
        "last_name": "Faviet",
        "email": "daniel.faviet@sqltutorial.org",
        "phone_number": "515.124.4169",
        "hire_date": "1994-08-16",
        "job_id": 6,
        "salary": 9000,
        "manager_id": 108,
        "department_id": 10
      },
      {
        "employee_id": 110,
        "first_name": "John",
        "last_name": "Chen",
        "email": "john.chen@sqltutorial.org",
        "phone_number": "515.124.4269",
        "hire_date": "1997-09-28",
        "job_id": 6,
        "salary": 8200,
        "manager_id": 108,
        "department_id": 10
      },
      {
        "employee_id": 111,
        "first_name": "Ismael",
        "last_name": "Sciarra",
        "email": "ismael.sciarra@sqltutorial.org",
        "phone_number": "515.124.4369",
        "hire_date": "1997-09-30",
        "job_id": 6,
        "salary": 7700,
        "manager_id": 108,
        "department_id": 10
      },
      {
        "employee_id": 112,
        "first_name": "Jose Manuel",
        "last_name": "Urman",
        "email": "jose manuel.urman@sqltutorial.org",
        "phone_number": "515.124.4469",
        "hire_date": "1998-03-07",
        "job_id": 6,
        "salary": 7800,
        "manager_id": 108,
        "department_id": 10
      },
      {
        "employee_id": 113,
        "first_name": "Luis",
        "last_name": "Popp",
        "email": "luis.popp@sqltutorial.org",
        "phone_number": "515.124.4567",
        "hire_date": "1999-12-07",
        "job_id": 6,
        "salary": 6900,
        "manager_id": 108,
        "department_id": 10
      },
      {
        "employee_id": 114,
        "first_name": "Den",
        "last_name": "Raphaely",
        "email": "den.raphaely@sqltutorial.org",
        "phone_number": "515.127.4561",
        "hire_date": "1994-12-07",
        "job_id": 14,
        "salary": 11000,
        "manager_id": 100,
        "department_id": 3
      },
      {
        "employee_id": 115,
        "first_name": "Alexander",
        "last_name": "Khoo",
        "email": "alexander.khoo@sqltutorial.org",
        "phone_number": "515.127.4562",
        "hire_date": "1995-05-18",
        "job_id": 13,
        "salary": 3100,
        "manager_id": 114,
        "department_id": 3
      },
      {
        "employee_id": 116,
        "first_name": "Shelli",
        "last_name": "Baida",
        "email": "shelli.baida@sqltutorial.org",
        "phone_number": "515.127.4563",
        "hire_date": "1997-12-24",
        "job_id": 13,
        "salary": 2900,
        "manager_id": 114,
        "department_id": 3
      },
      {
        "employee_id": 117,
        "first_name": "Sigal",
        "last_name": "Tobias",
        "email": "sigal.tobias@sqltutorial.org",
        "phone_number": "515.127.4564",
        "hire_date": "1997-07-24",
        "job_id": 13,
        "salary": 2800,
        "manager_id": 114,
        "department_id": 3
      },
      {
        "employee_id": 118,
        "first_name": "Guy",
        "last_name": "Himuro",
        "email": "guy.himuro@sqltutorial.org",
        "phone_number": "515.127.4565",
        "hire_date": "1998-11-15",
        "job_id": 13,
        "salary": 2600,
        "manager_id": 114,
        "department_id": 3
      },
      {
        "employee_id": 119,
        "first_name": "Karen",
        "last_name": "Colmenares",
        "email": "karen.colmenares@sqltutorial.org",
        "phone_number": "515.127.4566",
        "hire_date": "1999-08-10",
        "job_id": 13,
        "salary": 2500,
        "manager_id": 114,
        "department_id": 3
      },
      {
        "employee_id": 120,
        "first_name": "Matthew",
        "last_name": "Weiss",
        "email": "matthew.weiss@sqltutorial.org",
        "phone_number": "650.123.1234",
        "hire_date": "1996-07-18",
        "job_id": 19,
        "salary": 8000,
        "manager_id": 100,
        "department_id": 5
      },
      {
        "employee_id": 121,
        "first_name": "Adam",
        "last_name": "Fripp",
        "email": "adam.fripp@sqltutorial.org",
        "phone_number": "650.123.2234",
        "hire_date": "1997-04-10",
        "job_id": 19,
        "salary": 8200,
        "manager_id": 100,
        "department_id": 5
      },
      {
        "employee_id": 122,
        "first_name": "Payam",
        "last_name": "Kaufling",
        "email": "payam.kaufling@sqltutorial.org",
        "phone_number": "650.123.3234",
        "hire_date": "1995-05-01",
        "job_id": 19,
        "salary": 7900,
        "manager_id": 100,
        "department_id": 5
      },
      {
        "employee_id": 123,
        "first_name": "Shanta",
        "last_name": "Vollman",
        "email": "shanta.vollman@sqltutorial.org",
        "phone_number": "650.123.4234",
        "hire_date": "1997-10-10",
        "job_id": 19,
        "salary": 6500,
        "manager_id": 100,
        "department_id": 5
      },
      {
        "employee_id": 126,
        "first_name": "Irene",
        "last_name": "Mikkilineni",
        "email": "irene.mikkilineni@sqltutorial.org",
        "phone_number": "650.124.1224",
        "hire_date": "1998-09-28",
        "job_id": 18,
        "salary": 2700,
        "manager_id": 120,
        "department_id": 5
      },
      {
        "employee_id": 145,
        "first_name": "John",
        "last_name": "Russell",
        "email": "john.russell@sqltutorial.org",
        "phone_number": null,
        "hire_date": "1996-10-01",
        "job_id": 15,
        "salary": 14000,
        "manager_id": 100,
        "department_id": 8
      },
      {
        "employee_id": 146,
        "first_name": "Karen",
        "last_name": "Partners",
        "email": "karen.partners@sqltutorial.org",
        "phone_number": null,
        "hire_date": "1997-01-05",
        "job_id": 15,
        "salary": 13500,
        "manager_id": 100,
        "department_id": 8
      },
      {
        "employee_id": 176,
        "first_name": "Jonathon",
        "last_name": "Taylor",
        "email": "jonathon.taylor@sqltutorial.org",
        "phone_number": null,
        "hire_date": "1998-03-24",
        "job_id": 16,
        "salary": 8600,
        "manager_id": 100,
        "department_id": 8
      },
      {
        "employee_id": 177,
        "first_name": "Jack",
        "last_name": "Livingston",
        "email": "jack.livingston@sqltutorial.org",
        "phone_number": null,
        "hire_date": "1998-04-23",
        "job_id": 16,
        "salary": 8400,
        "manager_id": 100,
        "department_id": 8
      },
      {
        "employee_id": 178,
        "first_name": "Kimberely",
        "last_name": "Grant",
        "email": "kimberely.grant@sqltutorial.org",
        "phone_number": null,
        "hire_date": "1999-05-24",
        "job_id": 16,
        "salary": 7000,
        "manager_id": 100,
        "department_id": 8
      },
      {
        "employee_id": 179,
        "first_name": "Charles",
        "last_name": "Johnson",
        "email": "charles.johnson@sqltutorial.org",
        "phone_number": null,
        "hire_date": "2000-01-04",
        "job_id": 16,
        "salary": 6200,
        "manager_id": 100,
        "department_id": 8
      },
      {
        "employee_id": 192,
        "first_name": "Sarah",
        "last_name": "Bell",
        "email": "sarah.bell@sqltutorial.org",
        "phone_number": "650.501.1876",
        "hire_date": "1996-02-04",
        "job_id": 17,
        "salary": 4000,
        "manager_id": 123,
        "department_id": 5
      },
      {
        "employee_id": 193,
        "first_name": "Britney",
        "last_name": "Everett",
        "email": "britney.everett@sqltutorial.org",
        "phone_number": "650.501.2876",
        "hire_date": "1997-03-03",
        "job_id": 17,
        "salary": 3900,
        "manager_id": 123,
        "department_id": 5
      },
      {
        "employee_id": 200,
        "first_name": "Jennifer",
        "last_name": "Whalen",
        "email": "jennifer.whalen@sqltutorial.org",
        "phone_number": "515.123.4444",
        "hire_date": "1987-09-17",
        "job_id": 3,
        "salary": 4400,
        "manager_id": 101,
        "department_id": 1
      },
      {
        "employee_id": 201,
        "first_name": "Michael",
        "last_name": "Hartstein",
        "email": "michael.hartstein@sqltutorial.org",
        "phone_number": "515.123.5555",
        "hire_date": "1996-02-17",
        "job_id": 10,
        "salary": 13000,
        "manager_id": 100,
        "department_id": 2
      },
      {
        "employee_id": 202,
        "first_name": "Pat",
        "last_name": "Fay",
        "email": "pat.fay@sqltutorial.org",
        "phone_number": "603.123.6666",
        "hire_date": "1997-08-17",
        "job_id": 11,
        "salary": 6000,
        "manager_id": 201,
        "department_id": 2
      },
      {
        "employee_id": 203,
        "first_name": "Susan",
        "last_name": "Mavris",
        "email": "susan.mavris@sqltutorial.org",
        "phone_number": "515.123.7777",
        "hire_date": "1994-06-07",
        "job_id": 8,
        "salary": 6500,
        "manager_id": 101,
        "department_id": 4
      },
      {
        "employee_id": 204,
        "first_name": "Hermann",
        "last_name": "Baer",
        "email": "hermann.baer@sqltutorial.org",
        "phone_number": "515.123.8888",
        "hire_date": "1994-06-07",
        "job_id": 12,
        "salary": 10000,
        "manager_id": 101,
        "department_id": 7
      },
      {
        "employee_id": 205,
        "first_name": "Shelley",
        "last_name": "Higgins",
        "email": "shelley.higgins@sqltutorial.org",
        "phone_number": "515.123.8080",
        "hire_date": "1994-06-07",
        "job_id": 2,
        "salary": 12000,
        "manager_id": 101,
        "department_id": 11
      },
      {
        "employee_id": 206,
        "first_name": "William",
        "last_name": "Gietz",
        "email": "william.gietz@sqltutorial.org",
        "phone_number": "515.123.8181",
        "hire_date": "1994-06-07",
        "job_id": 1,
        "salary": 8300,
        "manager_id": 205,
        "department_id": 11
      }
    ],
    "dependents": [
      {
        "dependent_id": 1,
        "first_name": "Penelope",
        "last_name": "Gietz",
        "relationship": "Child",
        "employee_id": 206
      },
      {
        "dependent_id": 2,
        "first_name": "Nick",
        "last_name": "Higgins",
        "relationship": "Child",
        "employee_id": 205
      },
      {
        "dependent_id": 3,
        "first_name": "Ed",
        "last_name": "Whalen",
        "relationship": "Child",
        "employee_id": 200
      },
      {
        "dependent_id": 4,
        "first_name": "Jennifer",
        "last_name": "King",
        "relationship": "Child",
        "employee_id": 100
      },
      {
        "dependent_id": 5,
        "first_name": "Johnny",
        "last_name": "Kochhar",
        "relationship": "Child",
        "employee_id": 101
      },
      {
        "dependent_id": 6,
        "first_name": "Bette",
        "last_name": "De Haan",
        "relationship": "Child",
        "employee_id": 102
      },
      {
        "dependent_id": 7,
        "first_name": "Grace",
        "last_name": "Faviet",
        "relationship": "Child",
        "employee_id": 109
      },
      {
        "dependent_id": 8,
        "first_name": "Matthew",
        "last_name": "Chen",
        "relationship": "Child",
        "employee_id": 110
      },
      {
        "dependent_id": 9,
        "first_name": "Joe",
        "last_name": "Sciarra",
        "relationship": "Child",
        "employee_id": 111
      },
      {
        "dependent_id": 10,
        "first_name": "Christian",
        "last_name": "Urman",
        "relationship": "Child",
        "employee_id": 112
      },
      {
        "dependent_id": 11,
        "first_name": "Zero",
        "last_name": "Popp",
        "relationship": "Child",
        "employee_id": 113
      },
      {
        "dependent_id": 12,
        "first_name": "Karl",
        "last_name": "Greenberg",
        "relationship": "Child",
        "employee_id": 108
      },
      {
        "dependent_id": 13,
        "first_name": "Uma",
        "last_name": "Mavris",
        "relationship": "Child",
        "employee_id": 203
      },
      {
        "dependent_id": 14,
        "first_name": "Vivien",
        "last_name": "Hunold",
        "relationship": "Child",
        "employee_id": 103
      },
      {
        "dependent_id": 15,
        "first_name": "Cuba",
        "last_name": "Ernst",
        "relationship": "Child",
        "employee_id": 104
      },
      {
        "dependent_id": 16,
        "first_name": "Fred",
        "last_name": "Austin",
        "relationship": "Child",
        "employee_id": 105
      },
      {
        "dependent_id": 17,
        "first_name": "Helen",
        "last_name": "Pataballa",
        "relationship": "Child",
        "employee_id": 106
      },
      {
        "dependent_id": 18,
        "first_name": "Dan",
        "last_name": "Lorentz",
        "relationship": "Child",
        "employee_id": 107
      },
      {
        "dependent_id": 19,
        "first_name": "Bob",
        "last_name": "Hartstein",
        "relationship": "Child",
        "employee_id": 201
      },
      {
        "dependent_id": 20,
        "first_name": "Lucille",
        "last_name": "Fay",
        "relationship": "Child",
        "employee_id": 202
      },
      {
        "dependent_id": 21,
        "first_name": "Kirsten",
        "last_name": "Baer",
        "relationship": "Child",
        "employee_id": 204
      },
      {
        "dependent_id": 22,
        "first_name": "Elvis",
        "last_name": "Khoo",
        "relationship": "Child",
        "employee_id": 115
      },
      {
        "dependent_id": 23,
        "first_name": "Sandra",
        "last_name": "Baida",
        "relationship": "Child",
        "employee_id": 116
      },
      {
        "dependent_id": 24,
        "first_name": "Cameron",
        "last_name": "Tobias",
        "relationship": "Child",
        "employee_id": 117
      },
      {
        "dependent_id": 25,
        "first_name": "Kevin",
        "last_name": "Himuro",
        "relationship": "Child",
        "employee_id": 118
      },
      {
        "dependent_id": 26,
        "first_name": "Rip",
        "last_name": "Colmenares",
        "relationship": "Child",
        "employee_id": 119
      },
      {
        "dependent_id": 27,
        "first_name": "Julia",
        "last_name": "Raphaely",
        "relationship": "Child",
        "employee_id": 114
      },
      {
        "dependent_id": 28,
        "first_name": "Woody",
        "last_name": "Russell",
        "relationship": "Child",
        "employee_id": 145
      },
      {
        "dependent_id": 29,
        "first_name": "Alec",
        "last_name": "Partners",
        "relationship": "Child",
        "employee_id": 146
      },
      {
        "dependent_id": 30,
        "first_name": "Sandra",
        "last_name": "Taylor",
        "relationship": "Child",
        "employee_id": 176
      }
    ]
  }
},
  {
  "id": "ecommerce",
  "name": "E-Commerce Database",
  "description": "Tracks customers, orders, order items, and products.",
  "tables": [
    {
      "name": "Customers",
      "columns": [
        {
          "name": "customer_id",
          "type": "INT",
          "isPrimaryKey": true,
          "isNullable": false
        },
        {
          "name": "name",
          "type": "VARCHAR(100)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "email",
          "type": "VARCHAR(100)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "city",
          "type": "VARCHAR(50)",
          "isPrimaryKey": false,
          "isNullable": false
        }
      ]
    },
    {
      "name": "Orders",
      "columns": [
        {
          "name": "order_id",
          "type": "INT",
          "isPrimaryKey": true,
          "isNullable": false
        },
        {
          "name": "customer_id",
          "type": "INT",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "order_date",
          "type": "DATE",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "total_amount",
          "type": "DECIMAL(10,2)",
          "isPrimaryKey": false,
          "isNullable": false
        }
      ],
      "foreignKeys": [
        {
          "column": "customer_id",
          "referencedTable": "Customers",
          "referencedColumn": "customer_id"
        }
      ]
    },
    {
      "name": "OrderItems",
      "columns": [
        {
          "name": "item_id",
          "type": "INT",
          "isPrimaryKey": true,
          "isNullable": false
        },
        {
          "name": "order_id",
          "type": "INT",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "product_id",
          "type": "INT",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "quantity",
          "type": "INT",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "price",
          "type": "DECIMAL(10,2)",
          "isPrimaryKey": false,
          "isNullable": false
        }
      ],
      "foreignKeys": [
        {
          "column": "order_id",
          "referencedTable": "Orders",
          "referencedColumn": "order_id"
        },
        {
          "column": "product_id",
          "referencedTable": "Products",
          "referencedColumn": "product_id"
        }
      ]
    },
    {
      "name": "Products",
      "columns": [
        {
          "name": "product_id",
          "type": "INT",
          "isPrimaryKey": true,
          "isNullable": false
        },
        {
          "name": "product_name",
          "type": "VARCHAR(100)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "category",
          "type": "VARCHAR(50)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "price",
          "type": "DECIMAL(10,2)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "stock",
          "type": "INT",
          "isPrimaryKey": false,
          "isNullable": false
        }
      ]
    }
  ],
  "seedData": {
    "Customers": [
      {
        "customer_id": 101,
        "name": "Ananya Rao",
        "email": "ananya@example.com",
        "city": "Mumbai"
      },
      {
        "customer_id": 102,
        "name": "Kabir Kapoor",
        "email": "kabir@example.com",
        "city": "Delhi"
      },
      {
        "customer_id": 103,
        "name": "Diya Iyer",
        "email": "diya@example.com",
        "city": "Bengaluru"
      },
      {
        "customer_id": 104,
        "name": "Arjun Das",
        "email": "arjun@example.com",
        "city": "Kolkata"
      },
      {
        "customer_id": 105,
        "name": "Meera Nair",
        "email": "meera@example.com",
        "city": "Chennai"
      }
    ],
    "Orders": [
      {
        "order_id": 1001,
        "customer_id": 101,
        "order_date": "2026-06-01",
        "total_amount": 1500
      },
      {
        "order_id": 1002,
        "customer_id": 103,
        "order_date": "2026-06-05",
        "total_amount": 250
      },
      {
        "order_id": 1003,
        "customer_id": 101,
        "order_date": "2026-06-10",
        "total_amount": 45000
      },
      {
        "order_id": 1004,
        "customer_id": 104,
        "order_date": "2026-06-12",
        "total_amount": 799
      },
      {
        "order_id": 1005,
        "customer_id": 102,
        "order_date": "2026-06-15",
        "total_amount": 12400
      }
    ],
    "OrderItems": [
      {
        "item_id": 501,
        "order_id": 1001,
        "product_id": 201,
        "quantity": 1,
        "price": 1500
      },
      {
        "item_id": 502,
        "order_id": 1002,
        "product_id": 203,
        "quantity": 1,
        "price": 250
      },
      {
        "item_id": 503,
        "order_id": 1003,
        "product_id": 202,
        "quantity": 1,
        "price": 45000
      },
      {
        "item_id": 504,
        "order_id": 1004,
        "product_id": 204,
        "quantity": 1,
        "price": 799
      },
      {
        "item_id": 505,
        "order_id": 1005,
        "product_id": 205,
        "quantity": 2,
        "price": 6200
      }
    ],
    "Products": [
      {
        "product_id": 201,
        "product_name": "Wireless Headphones",
        "category": "Electronics",
        "price": 1500,
        "stock": 45
      },
      {
        "product_id": 202,
        "product_name": "Smart Laptop",
        "category": "Electronics",
        "price": 45000,
        "stock": 12
      },
      {
        "product_id": 203,
        "product_name": "USB-C Cable",
        "category": "Accessories",
        "price": 250,
        "stock": 120
      },
      {
        "product_id": 204,
        "product_name": "Leather Wallet",
        "category": "Fashion",
        "price": 799,
        "stock": 30
      },
      {
        "product_id": 205,
        "product_name": "Ergonomic Chair",
        "category": "Furniture",
        "price": 6200,
        "stock": 15
      }
    ]
  }
},
  {
  "id": "university",
  "name": "University Registrar Database",
  "description": "Manages student profiles, courses, grades, and enrollments.",
  "tables": [
    {
      "name": "Students",
      "columns": [
        {
          "name": "student_id",
          "type": "INT",
          "isPrimaryKey": true,
          "isNullable": false
        },
        {
          "name": "name",
          "type": "VARCHAR(100)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "cgpa",
          "type": "FLOAT",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "major",
          "type": "VARCHAR(50)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "enrollment_year",
          "type": "INT",
          "isPrimaryKey": false,
          "isNullable": false
        }
      ]
    },
    {
      "name": "Courses",
      "columns": [
        {
          "name": "course_id",
          "type": "VARCHAR(10)",
          "isPrimaryKey": true,
          "isNullable": false
        },
        {
          "name": "title",
          "type": "VARCHAR(100)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "credits",
          "type": "INT",
          "isPrimaryKey": false,
          "isNullable": false
        }
      ]
    },
    {
      "name": "Enrollments",
      "columns": [
        {
          "name": "enrollment_id",
          "type": "INT",
          "isPrimaryKey": true,
          "isNullable": false
        },
        {
          "name": "student_id",
          "type": "INT",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "course_id",
          "type": "VARCHAR(10)",
          "isPrimaryKey": false,
          "isNullable": false
        },
        {
          "name": "grade",
          "type": "VARCHAR(2)",
          "isPrimaryKey": false,
          "isNullable": true
        }
      ],
      "foreignKeys": [
        {
          "column": "student_id",
          "referencedTable": "Students",
          "referencedColumn": "student_id"
        },
        {
          "column": "course_id",
          "referencedTable": "Courses",
          "referencedColumn": "course_id"
        }
      ]
    }
  ],
  "seedData": {
    "Students": [
      {
        "student_id": 202301,
        "name": "Ishaan Verma",
        "cgpa": 9.2,
        "major": "Computer Science",
        "enrollment_year": 2023
      },
      {
        "student_id": 202302,
        "name": "Kriti Joshi",
        "cgpa": 8.7,
        "major": "Electrical Eng",
        "enrollment_year": 2023
      },
      {
        "student_id": 202401,
        "name": "Dev Bajwa",
        "cgpa": 7.9,
        "major": "Mechanical Eng",
        "enrollment_year": 2024
      },
      {
        "student_id": 202402,
        "name": "Zara Khan",
        "cgpa": 9.5,
        "major": "Computer Science",
        "enrollment_year": 2024
      },
      {
        "student_id": 202501,
        "name": "Rohan Deshmukh",
        "cgpa": 6.8,
        "major": "Civil Eng",
        "enrollment_year": 2025
      }
    ],
    "Courses": [
      {
        "course_id": "CS101",
        "title": "Intro to Programming",
        "credits": 4
      },
      {
        "course_id": "CS202",
        "title": "Database Systems",
        "credits": 3
      },
      {
        "course_id": "EE101",
        "title": "Basic Electricals",
        "credits": 4
      },
      {
        "course_id": "ME102",
        "title": "Thermodynamics",
        "credits": 3
      }
    ],
    "Enrollments": [
      {
        "enrollment_id": 7001,
        "student_id": 202301,
        "course_id": "CS101",
        "grade": "A"
      },
      {
        "enrollment_id": 7002,
        "student_id": 202301,
        "course_id": "CS202",
        "grade": "A+"
      },
      {
        "enrollment_id": 7003,
        "student_id": 202302,
        "course_id": "EE101",
        "grade": "B"
      },
      {
        "enrollment_id": 7004,
        "student_id": 202401,
        "course_id": "ME102",
        "grade": "C"
      },
      {
        "enrollment_id": 7005,
        "student_id": 202402,
        "course_id": "CS101",
        "grade": "O"
      },
      {
        "enrollment_id": 7006,
        "student_id": 202402,
        "course_id": "CS202",
        "grade": "A"
      }
    ]
  }
}
];

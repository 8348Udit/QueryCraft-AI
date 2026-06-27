# QueryCraft AI: Enterprise SQL Generator & Security Hub

QueryCraft AI is a full-stack, enterprise-grade application that translates natural language prompts into executable SQL queries, dry-runs statements to assess security risks, executes queries against isolated mock schemas (Company HR, E-Commerce, and University Registrar), and records granular audit trails.

The application features **enterprise-grade authorization controls, brute-force lockouts, session managers, and multi-factor authentication (MFA)**, making it highly secure and production-ready.

---

## 🏗️ Folder Structure & Architecture

```
QueryCraft AI/
├── server/                         # Express + TypeScript Backend
│   ├── src/
│   │   ├── config/                 # DB connections & JWT settings
│   │   ├── controllers/            # Auth, Queries, and Audit controllers
│   │   ├── db/                     # SQLite initialization and seeds
│   │   ├── middleware/             # JWT Auth, RBAC, and Rate Limiters
│   │   ├── services/               # TOTP 2FA, Email simulation, and Risk scanners
│   │   ├── utils/                  # Server-side NLP translation logic
│   │   └── server.ts               # Express server entrypoint
│   ├── package.json
│   ├── tsconfig.json
│   └── .env                        # Private keys (Ignored by Git)
├── src/                            # React + TypeScript Frontend
│   ├── components/                 # UI Components (Editor, Input, Security Dashboard, Auth)
│   ├── context/                    # AuthContext (JWT interceptors & Session trackers)
│   ├── db/                         # Schema Template definitions
│   ├── utils/                      # Client-side translators
│   ├── App.tsx                     # Main dashboard page
│   ├── index.css                   # Global core styling
│   └── main.tsx                    # React root entry point
├── vite.config.ts                  # Vite config (Configured proxy to /api)
├── package.json                    # Frontend dependencies
├── tsconfig.json                   # Frontend typescript settings
└── .gitignore                      # Git ignore rules for node_modules, database files, and secrets
```

---

## ⚡ Setup & Local Run Instructions

### Prerequisites
- Node.js (v18+ recommended)
- NPM

### Step 1: Install Dependencies
Open a terminal in the root project folder:
```bash
# Install frontend dependencies
npm install

# Navigate to backend and install server dependencies
cd server
npm install
```

### Step 2: Build & Start the Backend (Port 5000)
```bash
cd server
npm run build
npm start
```
*On startup, the server automatically creates the directories and databases (`data/system.db` and `data/mock_execution.db`) and seeds the default user accounts and schema records.*

### Step 3: Run the Frontend Dev Client (Port 5173)
Open a new terminal in the root folder:
```bash
npm run dev
```
Open **`http://localhost:5173`** in your browser. All API requests targeting `/api` will be proxied to the backend server.

---

## 🛡️ Seeded Credentials for Testing

| Username / Email | Password | Role | Permissions |
| :--- | :--- | :--- | :--- |
| **`superadmin`** | `SuperAdmin123!` | Super Admin | Full system control. |
| **`admin`** | `Admin123!` | Admin | Access Security Hub, change user roles, search audit logs. |
| **`dbmanager`** | `DbManager123!` | Database Manager | Generate, explain, and run SELECT / INSERT / UPDATE / DELETE queries. |
| **`analyst`** | `Analyst123!` | Analyst | Generate, explain, and execute SELECT queries. |
| **`viewer`** | `Viewer123!` | Viewer | Read-only access to tab visual layouts. Cannot execute queries. |

---

## 🔐 Key Security Features

1. **Brute Force Lockout:** Accounts are locked for 15 minutes after 5 consecutive failed login attempts to mitigate dictionary attacks.
2. **Two-Factor Authentication (2FA):** Setup Time-based One-Time Passwords (TOTP) using Google Authenticator or Microsoft Authenticator (QR code generation built-in).
3. **Session Management:** Monitor active device sessions and terminate remote sessions or logout from all devices in one click.
4. **Prompt Security Shield:** Natural language inputs are scanned for prompt injection keywords before forwarding to compilers.
5. **DML Warning Interceptors:** Queries performing updates or deletes are intercepted by a safety modal showing estimated affected rows and requiring a safety signature (`"confirm"` text check) to run.
6. **Granular Auditing:** All login/logouts, translations, and query execution metadata (SQL, IP, rows changed, speed) are compiled and exportable as CSV and PDF.

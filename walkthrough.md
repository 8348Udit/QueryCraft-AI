# Walkthrough - QueryCraft AI Security Upgrade

QueryCraft AI has been upgraded from a client-side mock translation app to a **full-stack secure enterprise SQL tool**. The backend is powered by Node.js, Express, TypeScript, and SQLite, providing robust authentication, role-based access checks, audit logs, and prompt security scans.

---

## Architectural Changes & Components

### 🖥️ Secure Express Backend
A new Node.js backend has been scaffolded under `server/` with:
- **JWT + Refresh Token Authentication:** Short-lived access tokens (15m) are stored in memory/headers; long-lived refresh tokens (7d) are securely stored in the SQLite `sessions` table.
- **Bcrypt Hashing:** Passwords are never saved in plaintext; they are hashed with a salt factor of 10.
- **Rate Limiting & Lockouts:** Strict auth limits (max 5 requests per 15 mins) protect login endpoints. Accounts are automatically locked for 15 minutes after 5 consecutive failures.
- **TOTP 2FA Shield:** Integrated Google Authenticator TOTP support via `speakeasy` and `qrcode` data URIs.

### 💾 Separate SQLite Datastores
To enforce security boundaries, the system maintains two separate database files:
1. `system.db`: Houses `users` profiles, hashed device `sessions`, and the `audit_logs` table.
2. `mock_execution.db`: Holds the isolated database schemas (Company HR, E-Commerce, and University Registrar) with 150+ seeded records. Dynamic query execution runs strictly against this database, ensuring zero contamination of user accounts or log details.

---

## Interactive Security Features Walkthrough

### 1. Unified Authentication Gate (`AuthScreen.tsx`)
On first load, users are greeted with a glassmorphic login screen. 
- **Role Selector:** For developer testing convenience, the registration screen includes a role selector dropdown so you can register accounts with specific permissions.
- **Mock Mail Logs:** Since email servers are not active on local localhost setups, verification tokens and password reset links are printed directly to the server terminal, and a **"Dev Testing Aid"** banner is rendered on-screen to click and simulate the link actions in one click.

### 2. Role-Based Access Control (RBAC) Checks
The system restricts operations based on the logged-in user's role:
- **Viewer:** Read-only access. The results panel is locked, and executing queries returns a permission warning.
- **Analyst:** Can translate prompts and execute `SELECT` queries only.
- **Database Manager:** Can execute data-modifying queries (`INSERT`, `UPDATE`, `DELETE`).
- **Admin / Super Admin:** Can access the **Security Hub** tab, search/filter audit logs, promote or demote user roles, and alter mock schemas.

### 3. Risk Interception Modal (`RiskConfirmationModal.tsx`)
If an analyst or manager attempts to run a query containing destructive keywords (e.g. `UPDATE`, `DELETE`, `DROP`, `TRUNCATE`), the execution is intercepted. 
- A warning screen calculates the estimated affected rows from SQLite.
- The user is required to check a consent box and type **"confirm"** in a text box to execute.

### 4. Admin Security Hub & Exports (`SecurityDashboard.tsx`)
Admins can access a dedicated tab panel containing:
- **Statistics widgets:** Tracking active users, lockouts, DML modifications count, and connection pools.
- **User Management panel:** Dropdown selectors to change roles instantly.
- **Searchable Audit Logs table:** Filtering execution speeds, IP addresses, browser agents, and query strings.
- **CSV & PDF Exporters:** Dispatches secure document downloads for audit compliance.

---

## Local Verification Commands

### Start the Backend Server (Port 5000)
```powershell
cd server
npm install
npm run build
npm start
```

### Start the Frontend Dev Server (Port 5173)
```powershell
npm run dev
```
*(The Vite config has been proxy-mapped so `/api` routes are securely forwarded to the backend on port 5000).*

### Seeded Credentials for Testing
- **Super Admin:** `superadmin` / `SuperAdmin123!`
- **Admin:** `admin` / `Admin123!`
- **Database Manager:** `dbmanager` / `DbManager123!`
- **Analyst:** `analyst` / `Analyst123!`
- **Viewer:** `viewer` / `Viewer123!`

# Software Evaluation Project Report - NEXUM AI SQL Assistant

## 1. Abstract
NEXUM (QueryCraft AI) is a full-stack secure database translation and management solution designed to facilitate natural language database interaction. Combining heuristics compilers and generative LLMs, the system processes raw text prompts to create, validate, explain, and optimize SQL queries against sandbox schema targets. Granular Role-Based Access Control (RBAC), brute-force account lockout limits, double-factor Google TOTP authorization, and parameterized query execution ensure the highest levels of enterprise compliance.

---

## 2. Database Entity Relationship Model (ER Schema)

```
[System Database - system.db]
+------------------+         +----------------------+
|     users        |         |      sessions        |
+------------------+         +----------------------+
| id (PK)          |<------->| id (PK)              |
| username (Unique)|         | user_id (FK)         |
| email (Unique)   |         | refresh_token (Hash) |
| password_hash    |         | device_info          |
| role             |         | ip_address           |
| two_factor_secret|         | expires_at           |
| is_verified      |         +----------------------+
+------------------+
        |
        |
        v
+------------------+
|    audit_logs    |
+------------------+
| id (PK)          |
| user_id (FK)     |
| username         |
| action           |
| executed_sql     |
| execution_status |
| execution_time_ms|
| risk_level       |
| timestamp        |
+------------------+
```

---

## 3. API Route Inventory

### 3.1 Authentication Services
- `POST /api/auth/register` - Registers profiles with Bcrypt-hashed passwords.
- `POST /api/auth/login` - Authenticates sessions (resolves credentials, checks lockouts, processes 2FA codes).
- `POST /api/auth/refresh` - Rotates expired access JWTs.
- `POST /api/auth/logout` - Revokes the current device session.
- `POST /api/auth/logout-all` - Ends all sessions across all logged-in devices.
- `GET /api/auth/sessions` - List currently active login sessions.
- `POST /api/auth/change-password` - Updates passwords after validating the old password.

### 3.2 SQL Processing Services
- `POST /api/queries/translate` - Compiles text prompts into SQL.
- `POST /api/queries/dry-run` - Estimates statement risk levels and counts affected rows.
- `POST /api/queries/execute` - Runs queries against the isolated SQLite test database.
- `POST /api/queries/optimize` - Compiles suggestions, optimized SQL rewrites, and `EXPLAIN QUERY PLAN` scans.

---

## 4. Verification & Testing

### 4.1 Unit Testing Scenarios
1. **Bcrypt Integrity:** Verify that registering two users with the same password yields entirely different, secure salt hashes.
2. **Access Control:** Confirm that a request sent to `/api/queries/execute` with a `Viewer` JWT returns `403 Forbidden`.
3. **Lockout Validation:** Verify that entering incorrect passwords 5 times locks the user out for 15 minutes, rejecting even valid passwords.
4. **Parameterization:** Run input queries with quote injection strings (e.g. `' OR 1=1 --`) and confirm they compile safely.

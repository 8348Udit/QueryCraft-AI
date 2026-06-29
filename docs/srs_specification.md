# Software Requirement Specification (SRS) - NEXUM AI SQL Assistant

## 1. Introduction

### 1.1 Document Purpose
This document specifies the software requirements for NEXUM (QueryCraft AI), an enterprise-grade AI-powered natural language to SQL translator, validator, and auditor.

### 1.2 System Scope
NEXUM bridges natural language requests and SQLite databases, utilizing customized compilers and LLMs to produce SQL. It strictly controls access using Role-Based Access Control (RBAC) across five roles, logs every action, and scans inputs for prompt injections and dangerous execution risks.

---

## 2. Overall Description

### 2.1 System Architecture Diagram
```mermaid
graph TD
    Client[React Frontend - Port 5173] <-->|HTTPS / JSON / JWT| API[Express Backend - Port 5000]
    
    subgraph Security Layer
        API --> Guard[RBAC & Rate Limiting Middleware]
        Guard --> Scan[Prompt Injection Scanner]
        Guard --> Opt[Query Optimizer & EXPLAIN PLAN]
    end
    
    subgraph Isolated Databases
        Guard --> SystemDB[(system.db - Users & Audits)]
        Guard --> ExecutionDB[(mock_execution.db - HR/E-commerce/Uni Schema)]
    end
```

### 2.2 Sequence Diagram: JWT Auth & 2FA Flow
```mermaid
sequenceDiagram
    actor User
    participant Client as React Client
    participant Server as Express Server
    participant DB as System Database

    User->>Client: Input Username & Password
    Client->>Server: POST /api/auth/login
    Server->>DB: Check User & Lockout status
    DB-->>Server: User Profile (Active, 2FA Enabled)
    
    alt 2FA is Enabled
        Server-->>Client: Response (2FA Required)
        Client->>User: Request OTP Code
        User->>Client: Input 6-Digit TOTP Code
        Client->>Server: POST /api/auth/login (with Code)
        Server->>Server: Validate speakeasy TOTP secret
    end
    
    Server->>DB: Create Session & Token pair
    Server-->>Client: 200 OK (Access JWT + Refresh Token)
    Client->>User: Mount Main Workspace Dashboard
```

---

## 3. Specific Requirements

### 3.1 Functional Requirements

#### 3.1.1 User Authentication & Profile
- **RF-1:** Users must log in via credentials or register new accounts.
- **RF-2:** Accounts must lock out for 15 minutes after 5 consecutive failed login attempts (Brute force protection).
- **RF-3:** Users can set up Google Authenticator 2FA via QR Code.

#### 3.1.2 SQL Translation & Compilation
- **RF-4:** Supports translating prompts to CTEs, subqueries, group by, window functions, and order aggregates.
- **RF-5:** Dispatches multiple alternatives ranked by confidence.

#### 3.1.3 Executer & Optimizer
- **RF-6:** Dry-run queries to estimate risk levels (LOW, MEDIUM, HIGH, CRITICAL).
- **RF-7:** Display SQLite EXPLAIN plans and offer optimization scores.

#### 3.1.4 Admin & Compliance Control
- **RF-8:** Admin tab displays statistics, log grids, and CSV/PDF exporters.
- **RF-9:** Admins can adjust users' roles instantly.

### 3.2 Non-Functional Requirements
- **RNF-1 (Security):** All passwords must be Bcrypt-hashed. Isolated execution databases must be separated from authentication data.
- **RNF-2 (Performance):** Average local translation compilation time must be <100ms.
- **RNF-3 (Usability):** Layout must be fully responsive and optimized for glassmorphic dark modes.

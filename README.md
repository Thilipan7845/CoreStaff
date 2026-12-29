# CoreStaff — Employee Management System

CoreStaff is a full-stack, dual-portal Employee Management System (EMS) designed for workforce operations, attendance tracking, leave management, payroll processing, project and task tracking, shift scheduling, training, helpdesk support, and organizational administration.

---

## 1. Product Purpose & Capabilities

CoreStaff separates day-to-day employee self-service from organization-wide HR and administrative operations across two coordinated interfaces:

- **Employee Portal:** Self-service dashboard, profile and photo management, daily check-in/check-out, attendance history with custom date-range filtering, leave requests, finalized payroll history, assigned projects/tasks, shift schedules, training programs and assessments, helpdesk tickets, suggestions, notifications, and personal settings.
- **Admin Portal:** Workforce analytics, employee lifecycle management, department and role administration, organization-wide attendance monitoring and CSV exports, leave approvals, payroll generation/finalization (CSV and PDF), project/task management, shift management, training program authoring and reporting, helpdesk queue, suggestions review, notification broadcasts, company settings, and audit logs.

---

## 2. Technology Stack

- **Backend:** FastAPI, Python 3.11+, SQLAlchemy 2.x, PyMySQL, Pydantic v2, PyJWT, `pwdlib` (Argon2) / `passlib` (bcrypt), Pillow
- **Database:** MySQL 8.0 (`employee_portal`)
- **Frontend:** React 19, Vite, Tailwind CSS v4, React Router, TanStack Query, React Hook Form, Axios, Recharts, Lucide React, Sonner

---

## 3. Core Modules

| Module | Employee Capabilities | Admin Capabilities |
|---|---|---|
| **Authentication & Onboarding** | Sign in, self-registration, password change, logout | Admin registration approval queue, token revocation |
| **Employees & Profiles** | View/update permitted profile fields, upload/crop photo | Employee CRUD, search/filter, active/inactive status |
| **Attendance** | Check-in/out, IST 9 AM–5 PM rules, Monthly & Custom Date Range, CSV | Organization roster, date/month/department filters, CSV export |
| **Leave Management** | Apply for leave, overlap checks, cancel pending requests | Approve/reject with remarks, working-day calculations |
| **Payroll** | View finalized salary statements (read-only) | Salary structures, monthly draft generation, finalization, CSV/PDF |
| **Projects & Tasks** | View assigned projects/tasks, report daily progress | Create projects/tasks, assign employees, monitor progress |
| **Daily Work Reports** | Mandatory work summary on employee logout (idempotent) | View and filter submitted daily work reports |
| **Shifts & Training** | View shifts, request changes, complete unlocked courses/MCQs | Configure shifts, author courses/materials/MCQs, certificates, CSV |
| **Helpdesk & Suggestions** | Submit tickets/suggestions, reply, reopen resolved tickets | Manage ticket queue, update statuses, reply to suggestions |
| **Settings & Audit** | Theme, notification preferences, profile photo | Company profile/logo, user access overview, audit log |

---

## 4. Role-Based Access Model

| Role | Portal Access | Enforcement |
|---|---|---|
| **Admin** | Full Admin Portal + Employee Portal | `require_admin` (FastAPI) & `AdminRoute` (React) |
| **HR Manager** | Employee Portal only | Restricted from Admin routes/APIs (`HTTP 403`) |
| **Department Manager** | Employee Portal only | Restricted from Admin routes/APIs (`HTTP 403`) |
| **Employee** | Employee Portal only | Own records only; restricted from Admin routes/APIs (`HTTP 403`) |

---

## 5. Architecture Overview

- **Client (`frontend/`):** React 19 SPA with lazy-loaded routes, centralized Axios client (`VITE_API_BASE_URL`), TanStack Query caching/invalidation, and Light/Dark theme persistence.
- **API (`backend/`):** Stateless FastAPI application with modular routers (`backend/routers/`), SQLAlchemy ORM (`backend/models.py`), Pydantic validation (`backend/schemas.py`), and an optional in-process background worker (`automatic_logout_worker`) that closes expired attendance sessions at the 5:00 PM IST cutoff.
- **Database (`MySQL 8.0`):** Relational schema (`employee_portal`) accessed exclusively through FastAPI; never exposed directly to the browser.

---

## 6. Prerequisites

- Python `3.11+`
- Node.js `20+` and `npm`
- MySQL `8.0+`

---

## 7. Local Development Setup

### A. Database Initialization

Create the MySQL database and a dedicated application user:

```sql
CREATE DATABASE employee_portal CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Tables and baseline schema checks are initialized automatically by FastAPI on startup.

### B. Backend Installation & Startup

```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate
# Linux/macOS: source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env` with your local MySQL credentials and a generated `JWT_SECRET_KEY` (`python -c "import secrets; print(secrets.token_hex(32))"`). For local development, set `APP_ENV=development` (or `ENABLE_API_DOCS=true`).

Start the backend server:

```bash
uvicorn main:app --host 127.0.0.1 --port 8001
```

### C. Frontend Installation & Startup

```bash
cd frontend
npm install
cp .env.example .env
```

Set `VITE_API_BASE_URL=http://127.0.0.1:8001` in `frontend/.env`, then start Vite:

```bash
npm run dev
```

The frontend runs on `http://localhost:5173`.

---

## 8. Testing

### Backend Isolated Unit & Workflow Tests

```bash
cd backend
python -m compileall -q .
python -m unittest discover -s tests -v
```

*(Tests run against in-memory objects and SQLite `:memory:` without modifying any live MySQL database.)*

### Frontend Lint & Production Build

```bash
cd frontend
npm run lint
npm run build
```

---

## 9. Security Considerations

- **Never commit `.env` files, database dumps, or `backend/uploads/`** (excluded via `.gitignore`).
- **Authentication & Sessions:** Passwords use Argon2/bcrypt (`pwdlib`); logout revokes JWT `jti` values in `revoked_tokens`.
- **Object-Level Authorization:** Employees can only access their own profile, attendance, payroll, leaves, and profile photos (`403` otherwise).
- **Upload Validation:** Profile photos/logos validate image dimensions and formats via Pillow; training materials validate extensions and magic bytes.
- **Production Diagnostics Fail-Closed:** Setting `APP_ENV=production` automatically disables `/docs`, `/redoc`, `/openapi.json`, and `/db-test` unless explicitly enabled.

---

## 10. Production Deployment Considerations

Local development defaults are **not** sufficient for public production or high-concurrency workloads (such as a future `7,000+` concurrent-user target, which has **not** been load-tested or validated):

- Run behind an **HTTPS/TLS reverse proxy** (Nginx/ALB) with strict `CORS_ORIGINS` and `VITE_API_BASE_URL`.
- Use **Gunicorn + Uvicorn workers** with `RUN_BACKGROUND_WORKER=false` on web workers and a **single dedicated scheduler/worker** with `RUN_BACKGROUND_WORKER=true`.
- Replace in-memory auth rate limiting with **Redis** for multi-worker consistency.
- Tune MySQL connection pooling (`DB_POOL_SIZE`, `DB_MAX_OVERFLOW`), add read replicas where needed, and configure automated encrypted `mysqldump` backups + restore drills.
- Move local `backend/uploads/` to **object storage** (e.g., S3/Azure Blob) and configure centralized logging, monitoring, and k6/Locust load testing before production cutover.

---

## 11. Proprietary Ownership & Licensing

Copyright (c) 2026 Thilipan VS. All rights reserved.

This project is **proprietary software** and is **not** licensed under an open-source licence. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for owner-approved proprietary terms and third-party notices (qualified legal review has not been performed and is recommended before commercial use).

# Shunno HRM — Architecture Plan

## 1. Product
Multi-tenant HRM SaaS for Bangladeshi companies under the Shunno HRM brand (domain configured at deploy time).
One platform for employee records, attendance, leave, payroll, daily report rating & bonus,
recruitment, performance, recognition, eNPS, help desk, reports and a superadmin layer.
Web Admin panel + Employee self-service portal. Bangla / English, light theme default.

## 2. Tech Stack
| Layer | Choice | Notes |
|---|---|---|
| Frontend | Next.js 16 (App Router), React 19 | Web admin + employee portal + public landing page |
| Backend | Hono.js (`/api/v1`) | Versioned JSON API, ready for Android/iOS clients |
| Database | SQLite via Cloudflare D1 dialect | Local run uses Node built-in `node:sqlite`; same SQL works on D1 |
| File storage | Cloudflare R2 (adapter) | Local stores metadata only; R2 binding plugs in on deploy |
| Auth | Email + password, JWT (HS256) | `hono/jwt`, scrypt password hashing, role + client-side guards |
| Money | Integer minor units (poisha) | No floats for money |
| Time | Store UTC, display Asia/Dhaka | `Intl.DateTimeFormat` with `Asia/Dhaka` |

## 3. Repository Layout
```
autonovaq-hrm/
  ARCHITECTURE.md
  README.md
  apps/
    api/                 Hono + node:sqlite (D1 compatible)
      src/schema.sql     Full multi-tenant schema
      src/db.js          DB adapter (swap for D1 binding in prod)
      src/auth.js        JWT + RBAC middleware
      src/routes/*.js    Module routes
      src/seed.js        Demo seed data
    web/                 Next.js app
      app/               Landing, login, register, /app/*, /employee/*
      lib/               API client, i18n, session
      components/        Shared UI primitives
```

## 4. Multi-Tenancy & Security
- Every business table carries `company_id`. Every query filters by the JWT's `companyId`.
- Superadmin (`role=superadmin`, `company_id NULL`) sees companies, plans, stats, never tenant HR data.
- Roles: superadmin, company_admin, hr_manager, branch_manager, accountant, employee.
- Permission checks in the API; role-based menu in the web app.
- No cross-tenant read/write: all write paths take `companyId` from the token, not the body.
- Audit log on every sensitive change (who, when, what). Money/payroll rows are never deleted;
  corrections are new entries.
- No secrets in code. `.env` is gitignored; `.env.example` documents variable names.

## 5. Module Map (API under /api/v1)
- **auth** — register company (tenant + admin), login, me, login history.
- **platform** (superadmin) — companies, plans, stats, subscription status.
- **org** — branches, departments, designations, shifts, holidays, leave types, settings.
- **employees** — CRUD, profile, custom fields, documents, onboarding checklist, exit/settlement draft.
- **attendance** — check-in/out (GPS, selfie, QR, WFH), manual entry, correction requests.
- **leave** — apply, approve/reject, balances, holiday-aware day count.
- **approvals** — unified inbox aggregating leave, attendance correction, expense, advance, loan, info-change.
- **payroll** — run generation with attendance/leave/bonus flow-in, tax/PF from settings, payslips,
  bank/bKash export lists, mark paid, audit trail.
- **daily-report** — submit, rate (no self-rating), monthly leaderboard, monthly bonus into payroll.
- **bonus** — awards with budget guard (allocated/spent/remaining).
- **notices** — company/branch notices, birthday & anniversary reminders, read tracking.
- **expenses**, **recruitment** (jobs, applicants, onboarding), **performance**, **assets**,
  **recognition**, **enps** (anonymous), **helpdesk** (tickets + replies), **reports**
  (summaries, CSV, saved custom report builder), **dashboard** KPIs.

## 6. Payroll Formula
```
Gross   = Basic + House Rent + Medical + Transport + Other Allowance
        + Overtime + Festival Bonus + Approved Monthly Bonus + Approved Bonus
Deduce  = Attendance deduction + Advance installment + Loan installment
        + Income Tax (settings slabs) + PF employee share (settings rate) + Other
Net     = Gross - Deduce   (every line shown on the payslip)
```
Rules: rates come only from Settings; unset rate = feature off. Attendance, leave and approved
bonuses flow in automatically. Processing writes an audit log. No automatic payment.

## 7. Local Run
- API: `http://127.0.0.1:4000` (Hono + node:sqlite, file `apps/api/data/hrm.db`).
- Web: `http://127.0.0.1:3000`.
- `npm install` → `npm run seed` → `npm run dev`.
- Demo logins printed by the seed.

## 8. Cloudflare Deploy Path (next step, needs credentials)
- API → Cloudflare Worker (`hono` app already framework-agnostic), D1 binding replaces `db.js`.
- Files → R2 binding through a small storage adapter; permission-checked download route.
- Web → Cloudflare Pages / Workers with `next-on-pages`.
- Domain: `hrm.autonovaq.com`. Credentials are supplied separately, never committed.

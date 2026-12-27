# Shunno HRM

Multi-tenant HRM SaaS for Bangladeshi companies — employee records, attendance, leave,
payroll (bank/bKash lists), daily report rating, monthly bonus, recruitment, performance,
recognition, eNPS, help desk and reports. Bangla / English. Light theme default.

- Architecture plan: [`ARCHITECTURE.md`](./ARCHITECTURE.md)
- API: Hono.js (`apps/api`, `/api/v1`)
- Web: Next.js 16 App Router (`apps/web`)
- DB: SQLite via Node built-in `node:sqlite` (same SQL dialect as Cloudflare D1)

## Run locally

```bash
npm install
npm run seed      # creates demo data + logins
npm run dev       # API on http://127.0.0.1:4000, Web on http://127.0.0.1:3000
```

Open http://127.0.0.1:3000

### Demo logins
| Role | Email | Password |
|---|---|---|
| CEO (admin power) | saikat@shunnohrm.com | ceo123 |
| CTO (admin power) | shahadat@shunnohrm.com | admin123 |
| CMO (admin power) | rokknuzzaman@shunnohrm.com | admin123 |
| Employee (self-service) | rasel@shunnohrm.com | emp123 |
| Super Admin (platform) | superadmin@shunnohrm.com | super123 |
| Second tenant admin | beta@shunnohrm.com | beta123 |

## Environment
Copy `.env.example` values as needed. Defaults work for localhost without a `.env` file.
Never commit real secrets. The database file lives in `apps/api/data/hrm.db` (gitignored).

## What works now
- Company registration (creates tenant + admin), login, JWT auth, role checks, login history.
- Superadmin platform view: companies, plans, stats, suspend/activate.
- Employees: CRUD, profile, custom fields, documents, onboarding checklist, resign + final settlement draft.
- Attendance: GPS/WFH check-in/out, geofence flag, manual entry, correction requests + approvals.
- Leave: types, balances, holiday-aware application, approval → attendance sync.
- Unified Approval Inbox: leave, attendance correction, expense, advance, loan, bonus.
- Payroll: attendance/bonus/advance/loan flow-in, tax slabs/PF/gratuity from Settings, payslip,
  bank/bKash CSV export, mark paid, corrections with audit log.
- Daily report + rating (no self-rating) + monthly leaderboard; bonus with budget guard.
- Notices + read status, birthdays & anniversaries, recruitment + hire → onboarding,
  performance, assets, recognition, anonymous eNPS, help desk, expenses, custom report builder + CSV,
  org setup, audit logs and Bangla/English switching.

## Cloudflare deploy (next step)
`db.js` is the only DB touch point. On deploy, replace it with the D1 binding (same SQL),
add an R2 binding for file uploads, and deploy the Hono app as a Worker. Cloudflare credentials
are supplied separately and never committed.

import { Hono } from 'hono';
import { all, get } from '../db.js';
import { dhakaDate, dhakaMonth } from '../util.js';
import { canApprove, isOwnerRole } from '../auth.js';

// CEO panel: company-wide view for the CEO and management (company admin).
const ceo = new Hono();

function requireCeo(c) {
  const role = c.get('user')?.role;
  return isOwnerRole(role) || role === 'ceo';
}

ceo.get('/ceo/overview', (c) => {
  if (!requireCeo(c)) return c.json({ error: 'CEO panel is only for the CEO and management' }, 403);
  const cid = c.get('companyId');
  const today = dhakaDate();
  const month = dhakaMonth();
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-31`;

  const company = get('SELECT id, name, slug, logo_url FROM companies WHERE id = ?', cid);

  // ---- People ----
  const total = get('SELECT COUNT(*) AS n FROM employees WHERE company_id = ? AND deleted_at IS NULL', cid).n;
  const active = get("SELECT COUNT(*) AS n FROM employees WHERE company_id = ? AND deleted_at IS NULL AND status = 'Active'", cid).n;
  const probation = get('SELECT COUNT(*) AS n FROM employees WHERE company_id = ? AND deleted_at IS NULL AND permanent = 0', cid).n;
  const byDepartment = all(`SELECT COALESCE(d.name, 'Unassigned') AS name, COUNT(e.id) AS count,
      COALESCE(SUM(e.basic_salary_minor), 0) AS basic_minor
    FROM employees e LEFT JOIN departments d ON d.id = e.department_id
    WHERE e.company_id = ? AND e.deleted_at IS NULL AND e.status != 'Resigned'
    GROUP BY e.department_id ORDER BY count DESC`, cid);
  const byDesignation = all(`SELECT COALESCE(g.name, 'Unassigned') AS name, COUNT(e.id) AS count
    FROM employees e LEFT JOIN designations g ON g.id = e.designation_id
    WHERE e.company_id = ? AND e.deleted_at IS NULL AND e.status != 'Resigned'
    GROUP BY e.designation_id ORDER BY count DESC`, cid);
  const byBranch = all(`SELECT COALESCE(b.name, 'Unassigned') AS name, COUNT(e.id) AS count
    FROM employees e LEFT JOIN branches b ON b.id = e.branch_id
    WHERE e.company_id = ? AND e.deleted_at IS NULL AND e.status != 'Resigned'
    GROUP BY e.branch_id ORDER BY count DESC`, cid);

  // ---- Attendance today ----
  const present = get("SELECT COUNT(*) AS n FROM attendance a JOIN employees e ON e.id = a.employee_id WHERE a.company_id = ? AND a.date = ? AND a.status = 'Present' AND e.deleted_at IS NULL", cid, today).n;
  const wfh = get("SELECT COUNT(*) AS n FROM attendance a JOIN employees e ON e.id = a.employee_id WHERE a.company_id = ? AND a.date = ? AND a.status = 'WFH' AND e.deleted_at IS NULL", cid, today).n;
  const onLeave = get("SELECT COUNT(*) AS n FROM attendance a JOIN employees e ON e.id = a.employee_id WHERE a.company_id = ? AND a.date = ? AND a.status = 'Leave' AND e.deleted_at IS NULL", cid, today).n;
  const late = get("SELECT COUNT(*) AS n FROM attendance a JOIN employees e ON e.id = a.employee_id WHERE a.company_id = ? AND a.date = ? AND a.late_minutes > 0 AND e.deleted_at IS NULL", cid, today).n;
  const marked = get("SELECT COUNT(*) AS n FROM attendance a JOIN employees e ON e.id = a.employee_id WHERE a.company_id = ? AND a.date = ? AND e.deleted_at IS NULL", cid, today).n;
  const unmarked = Math.max(0, active - marked);

  // ---- Pending approvals by type ----
  const pending = {
    leave: get("SELECT COUNT(*) AS n FROM leave_requests WHERE company_id = ? AND status = 'Pending'", cid).n,
    attendance_correction: get("SELECT COUNT(*) AS n FROM attendance_corrections WHERE company_id = ? AND status = 'Pending'", cid).n,
    expense: get("SELECT COUNT(*) AS n FROM expense_requests WHERE company_id = ? AND status = 'Pending'", cid).n,
    advance: get("SELECT COUNT(*) AS n FROM advance_salaries WHERE company_id = ? AND status = 'Pending'", cid).n,
    loan: get("SELECT COUNT(*) AS n FROM employee_loans WHERE company_id = ? AND status = 'Pending'", cid).n,
    bonus: get("SELECT COUNT(*) AS n FROM bonuses WHERE company_id = ? AND status = 'Pending'", cid).n,
  };
  pending.total = Object.values(pending).reduce((a, b) => a + b, 0);

  // ---- Money (this month) ----
  const payrollMonth = get(`SELECT COALESCE(SUM(i.gross),0) AS gross, COALESCE(SUM(i.net),0) AS net, COUNT(i.id) AS n
    FROM payroll_items i JOIN payroll_runs r ON r.id = i.run_id WHERE i.company_id = ? AND r.month = ?`, cid, month);
  const lastRun = get('SELECT * FROM payroll_runs WHERE company_id = ? ORDER BY month DESC LIMIT 1', cid);
  const payrollLast = lastRun
    ? { month: lastRun.month, status: lastRun.status, totalNet: get('SELECT COALESCE(SUM(net),0) AS s FROM payroll_items WHERE run_id = ?', lastRun.id).s }
    : null;
  const bonusApproved = get("SELECT COALESCE(SUM(amount_minor),0) AS s FROM bonuses WHERE company_id = ? AND month = ? AND status = 'Approved'", cid, month).s;
  const bonusPending = get("SELECT COALESCE(SUM(amount_minor),0) AS s FROM bonuses WHERE company_id = ? AND month = ? AND status = 'Pending'", cid, month).s;
  const expenseApproved = get("SELECT COALESCE(SUM(amount_minor),0) AS s FROM expense_requests WHERE company_id = ? AND status = 'Approved' AND expense_date >= ? AND expense_date <= ?", cid, monthStart, monthEnd).s;
  const dailyExpense = get("SELECT COALESCE(SUM(amount_minor),0) AS s FROM expense_requests WHERE company_id = ? AND status = 'Approved' AND expense_date = ?", cid, today).s;
  const advanceApproved = get("SELECT COALESCE(SUM(amount_minor),0) AS s FROM advance_salaries WHERE company_id = ? AND status = 'Approved' AND month = ?", cid, month).s;
  const loanOutstanding = get("SELECT COALESCE(SUM(remaining_minor),0) AS s FROM employee_loans WHERE company_id = ? AND status = 'Approved'", cid).s;

  // ---- Leave this month ----
  const leaves = {
    approved: get("SELECT COUNT(*) AS n FROM leave_requests WHERE company_id = ? AND status = 'Approved' AND from_date >= ? AND from_date <= ?", cid, monthStart, monthEnd).n,
    unpaidApproved: get("SELECT COUNT(*) AS n FROM leave_requests WHERE company_id = ? AND status = 'Approved' AND pay_type = 'unpaid' AND from_date >= ? AND from_date <= ?", cid, monthStart, monthEnd).n,
    days: get("SELECT COALESCE(SUM(days),0) AS s FROM leave_requests WHERE company_id = ? AND status = 'Approved' AND from_date >= ? AND from_date <= ?", cid, monthStart, monthEnd).s,
  };

  // ---- Engagement ----
  const openTickets = get("SELECT COUNT(*) AS n FROM tickets WHERE company_id = ? AND status != 'Resolved' AND deleted_at IS NULL", cid).n;
  const enpsSurvey = get('SELECT * FROM enps_surveys WHERE company_id = ? AND month = ?', cid, month);
  let enps = { month, response_count: 0, average: null, score: null };
  if (enpsSurvey) {
    const rows = all('SELECT score FROM enps_responses WHERE company_id = ? AND survey_id = ?', cid, enpsSurvey.id);
    if (rows.length) {
      const promoters = rows.filter((r) => r.score >= 9).length;
      const detractors = rows.filter((r) => r.score <= 6).length;
      enps = {
        month,
        response_count: rows.length,
        average: Math.round((rows.reduce((s, r) => s + r.score, 0) / rows.length) * 100) / 100,
        score: Math.round(((promoters - detractors) / rows.length) * 100),
      };
    }
  }
  const topPerformers = all(`SELECT e.id AS employee_id, e.name AS employee_name, COALESCE(g.name, '') AS designation_name,
      COUNT(rg.id) AS awards, COALESCE(SUM(rg.points),0) AS points
    FROM recognitions rg JOIN employees e ON e.id = rg.to_employee_id
    LEFT JOIN designations g ON g.id = e.designation_id
    WHERE rg.company_id = ? AND e.deleted_at IS NULL
    GROUP BY e.id ORDER BY points DESC, awards DESC LIMIT 6`, cid);

  // ---- Recent joiners & celebrations ----
  const recentJoiners = all(`SELECT e.id, e.name, e.code, e.joining_date, COALESCE(d.name, '') AS department_name,
      COALESCE(g.name, '') AS designation_name
    FROM employees e LEFT JOIN departments d ON d.id = e.department_id LEFT JOIN designations g ON g.id = e.designation_id
    WHERE e.company_id = ? AND e.deleted_at IS NULL ORDER BY e.joining_date DESC, e.id DESC LIMIT 6`, cid);
  const mm = month.slice(5, 7);
  const celebrations = all(`SELECT id, name, code, date_of_birth, joining_date FROM employees
    WHERE company_id = ? AND deleted_at IS NULL AND (date_of_birth LIKE ? OR joining_date LIKE ?)`, cid, `%-${mm}-%`, `%-${mm}-%`);

  return c.json({
    month, today, company,
    headcount: { total, active, probation, byDepartment, byDesignation, byBranch },
    attendance: { present, wfh, onLeave, late, marked, unmarked },
    pending, payroll: { month, current: { gross: Number(payrollMonth.gross || 0), net: Number(payrollMonth.net || 0), employees: Number(payrollMonth.n || 0) }, last: payrollLast },
    finance: {
      bonusApprovedMinor: Number(bonusApproved || 0), bonusPendingMinor: Number(bonusPending || 0),
      expenseApprovedMinor: Number(expenseApproved || 0), dailyExpenseMinor: Number(dailyExpense || 0),
      advanceApprovedMinor: Number(advanceApproved || 0), loanOutstandingMinor: Number(loanOutstanding || 0),
      bonusBudgetMinor: Number(get('SELECT value_json FROM settings WHERE company_id = ? AND key = ?', cid, 'bonusBudget')?.value_json ? JSON.parse(get('SELECT value_json FROM settings WHERE company_id = ? AND key = ?', cid, 'bonusBudget').value_json).allocatedMinor || 0 : 0),
    },
    leaves, openTickets, enps, topPerformers, recentJoiners, celebrations,
    canApprove: canApprove(c.get('user')?.role),
  });
});

export default ceo;

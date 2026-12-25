import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { nowIso, audit, dhakaDate, dhakaMonth, toMinor } from '../util.js';
import { employeeForUser, canApprove } from '../auth.js';

const misc = new Hono();

// ---------- Expenses ----------
misc.get('/expenses', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const emp = employeeForUser(user);
  const admin = canApprove(user.role);
  return c.json(admin
    ? all('SELECT x.*, e.name AS employee_name FROM expense_requests x JOIN employees e ON e.id = x.employee_id WHERE x.company_id = ? ORDER BY x.id DESC LIMIT 300', cid)
    : all('SELECT * FROM expense_requests WHERE company_id = ? AND employee_id = ? ORDER BY id DESC', cid, emp?.id || 0));
});

misc.post('/expenses', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const emp = employeeForUser(user);
  const b = await c.req.json().catch(() => ({}));
  const employeeId = emp ? emp.id : Number(b.employee_id);
  if (!employeeId || !b.amount) return c.json({ error: 'Amount is required' }, 400);
  const target = get('SELECT * FROM employees WHERE id = ? AND company_id = ? AND deleted_at IS NULL', employeeId, cid);
  if (!target) return c.json({ error: 'Employee not found' }, 404);
  // Owner / partner (company admin) expenses need no approval. The owner can also
  // give an employee permission (expense_auto_approve), then that employee's expenses need no approval.
  const owner = ['company_admin', 'superadmin'].includes(user.role);
  const auto = owner || !!target.expense_auto_approve;
  const now = nowIso();
  const r = run('INSERT INTO expense_requests (company_id, employee_id, category, amount_minor, expense_date, description, status, decided_by, decided_at, decision_note, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    cid, employeeId, b.category || 'General', toMinor(b.amount), b.expense_date || dhakaDate(), b.description || null,
    auto ? 'Approved' : 'Pending', auto ? user.sub : null, auto ? now : null,
    auto ? (owner ? 'Auto-approved (owner/partner)' : 'Auto-approved (pre-approved by owner)') : null, now);
  audit(cid, user.sub, auto ? 'expense.autoApprove' : 'expense.request', 'expense_request', r.id, { amount: b.amount, auto });
  return c.json(get('SELECT * FROM expense_requests WHERE id = ?', r.id));
});

// Per-module trash: jobs, applicants, assets, tickets (soft delete)
function moveToTrash(table, id, cid, user) {
  run(`UPDATE ${table} SET deleted_at = ? WHERE id = ? AND company_id = ?`, nowIso(), id, cid);
  audit(cid, user.sub, `${table}.trash`, table, id, null);
}

misc.delete('/jobs/:id', (c) => {
  const cid = c.get('companyId');
  if (!canApprove(c.get('user').role)) return c.json({ error: 'Not allowed' }, 403);
  moveToTrash('jobs', Number(c.req.param('id')), cid, c.get('user'));
  return c.json({ ok: true });
});

misc.delete('/applicants/:id', (c) => {
  const cid = c.get('companyId');
  if (!canApprove(c.get('user').role)) return c.json({ error: 'Not allowed' }, 403);
  moveToTrash('applicants', Number(c.req.param('id')), cid, c.get('user'));
  return c.json({ ok: true });
});

misc.delete('/assets/:id', (c) => {
  const cid = c.get('companyId');
  if (!canApprove(c.get('user').role)) return c.json({ error: 'Not allowed' }, 403);
  moveToTrash('assets', Number(c.req.param('id')), cid, c.get('user'));
  return c.json({ ok: true });
});

// ---------- Performance ----------
misc.get('/performance', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const emp = employeeForUser(user);
  const admin = canApprove(user.role);
  return c.json(admin
    ? all('SELECT p.*, e.name AS employee_name FROM performance_reviews p JOIN employees e ON e.id = p.employee_id WHERE p.company_id = ? ORDER BY p.id DESC', cid)
    : all('SELECT * FROM performance_reviews WHERE company_id = ? AND employee_id = ? ORDER BY id DESC', cid, emp?.id || 0));
});

misc.post('/performance', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json().catch(() => ({}));
  if (!b.employee_id || !b.period) return c.json({ error: 'Employee and period are required' }, 400);
  const r = run('INSERT INTO performance_reviews (company_id, employee_id, period, targets, kpis_json, score, feedback, reviewer_id, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    cid, b.employee_id, b.period, b.targets || null, JSON.stringify(b.kpis || []), b.score != null ? Number(b.score) : null,
    b.feedback || null, user.sub, nowIso());
  audit(cid, user.sub, 'performance.review', 'performance_review', r.id, { employee_id: b.employee_id });
  return c.json(get('SELECT * FROM performance_reviews WHERE id = ?', r.id));
});

// ---------- Assets ----------
misc.get('/assets', (c) => {
  const cid = c.get('companyId');
  return c.json(all(`SELECT a.*, e.name AS assigned_employee_name FROM assets a
    LEFT JOIN employees e ON e.id = a.assigned_employee_id WHERE a.company_id = ? AND a.deleted_at IS NULL ORDER BY a.id DESC`, cid));
});

misc.post('/assets', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json().catch(() => ({}));
  if (!b.tag || !b.name) return c.json({ error: 'Tag and name are required' }, 400);
  const r = run('INSERT INTO assets (company_id, tag, name, type, status) VALUES (?,?,?,?,?)',
    cid, b.tag, b.name, b.type || 'Equipment', 'Available');
  audit(cid, user.sub, 'asset.create', 'asset', r.id, { tag: b.tag });
  return c.json(get('SELECT * FROM assets WHERE id = ?', r.id));
});

misc.post('/assets/:id/assign', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const b = await c.req.json().catch(() => ({}));
  if (!b.employee_id) return c.json({ error: 'Employee is required' }, 400);
  run("UPDATE assets SET assigned_employee_id = ?, assigned_at = ?, status = 'Assigned', returned_at = NULL WHERE id = ? AND company_id = ?",
    b.employee_id, nowIso(), id, cid);
  audit(cid, user.sub, 'asset.assign', 'asset', id, { employee_id: b.employee_id });
  return c.json(get('SELECT * FROM assets WHERE id = ?', id));
});

misc.post('/assets/:id/return', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const asset = get('SELECT * FROM assets WHERE id = ? AND company_id = ?', id, cid);
  if (!asset) return c.json({ error: 'Asset not found' }, 404);
  audit(cid, user.sub, 'asset.return', 'asset', id, { from: asset.assigned_employee_id });
  run("UPDATE assets SET status = 'Available', returned_at = ?, assigned_employee_id = NULL WHERE id = ?", nowIso(), id);
  return c.json(get('SELECT * FROM assets WHERE id = ?', id));
});

// ---------- Recruitment ----------
misc.get('/jobs', (c) => {
  const cid = c.get('companyId');
  return c.json(all(`SELECT j.*, d.name AS department_name,
      (SELECT COUNT(*) FROM applicants a WHERE a.job_id = j.id) AS applicant_count
    FROM jobs j LEFT JOIN departments d ON d.id = j.department_id WHERE j.company_id = ? AND j.deleted_at IS NULL ORDER BY j.id DESC`, cid));
});

misc.post('/jobs', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json().catch(() => ({}));
  if (!b.title) return c.json({ error: 'Job title is required' }, 400);
  const r = run('INSERT INTO jobs (company_id, title, department_id, location, type, description, status, created_at) VALUES (?,?,?,?,?,?,?,?)',
    cid, b.title, b.department_id || null, b.location || null, b.type || 'full_time', b.description || null, b.status || 'Open', nowIso());
  audit(cid, user.sub, 'job.create', 'job', r.id, { title: b.title });
  return c.json(get('SELECT * FROM jobs WHERE id = ?', r.id));
});

misc.patch('/jobs/:id', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const b = await c.req.json().catch(() => ({}));
  const fields = ['title', 'department_id', 'location', 'type', 'description', 'status'].filter((f) => b[f] !== undefined);
  if (fields.length) {
    run(`UPDATE jobs SET ${fields.map((f) => `${f} = ?`).join(', ')} WHERE id = ? AND company_id = ?`,
      ...fields.map((f) => b[f]), id, cid);
  }
  return c.json(get('SELECT * FROM jobs WHERE id = ? AND company_id = ?', id, cid));
});

misc.get('/applicants', (c) => {
  const cid = c.get('companyId');
  const jobId = c.req.query('jobId');
  const rows = jobId
    ? all(`SELECT a.*, j.title AS job_title FROM applicants a LEFT JOIN jobs j ON j.id = a.job_id
           WHERE a.company_id = ? AND a.deleted_at IS NULL AND a.job_id = ? ORDER BY a.id DESC`, cid, Number(jobId))
    : all(`SELECT a.*, j.title AS job_title FROM applicants a LEFT JOIN jobs j ON j.id = a.job_id
           WHERE a.company_id = ? AND a.deleted_at IS NULL ORDER BY a.id DESC`, cid);
  return c.json(rows);
});

misc.post('/applicants', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const b = await c.req.json().catch(() => ({}));
  if (!b.name) return c.json({ error: 'Candidate name is required' }, 400);
  const r = run('INSERT INTO applicants (company_id, job_id, name, email, phone, cv_url, status, interview_at, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    cid, b.job_id || null, b.name, b.email || null, b.phone || null, b.cv_url || null, b.status || 'Applied',
    b.interview_at || null, b.notes || null, nowIso());
  audit(cid, user.sub, 'applicant.create', 'applicant', r.id, { name: b.name });
  return c.json(get('SELECT * FROM applicants WHERE id = ?', r.id));
});

misc.patch('/applicants/:id', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const b = await c.req.json().catch(() => ({}));
  const fields = ['status', 'interview_at', 'notes', 'job_id'].filter((f) => b[f] !== undefined);
  if (fields.length) {
    run(`UPDATE applicants SET ${fields.map((f) => `${f} = ?`).join(', ')} WHERE id = ? AND company_id = ?`,
      ...fields.map((f) => b[f]), id, cid);
  }
  audit(cid, user.sub, 'applicant.update', 'applicant', id, b);
  return c.json(get('SELECT * FROM applicants WHERE id = ? AND company_id = ?', id, cid));
});

// Hire an applicant -> creates employee + onboarding checklist
misc.post('/applicants/:id/hire', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const a = get('SELECT * FROM applicants WHERE id = ? AND company_id = ?', id, cid);
  if (!a) return c.json({ error: 'Applicant not found' }, 404);
  const b = await c.req.json().catch(() => ({}));
  const joining = b.joining_date || dhakaDate();
  const empId = tx(() => {
    const count = get('SELECT COUNT(*) AS n FROM employees WHERE company_id = ?', cid).n;
    const code = `EMP-${String(count + 1).padStart(4, '0')}`;
    const r = run(`INSERT INTO employees (company_id, code, name, email, phone, department_id, designation_id, branch_id, joining_date, employment_type, status, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      cid, code, a.name, a.email, a.phone, b.department_id || null, b.designation_id || null, b.branch_id || null,
      joining, 'full_time', 'Active', nowIso());
    const template = [
      ['Submit documents', 'HR', 3], ['Sign offer / appointment letter', 'HR', 2],
      ['Collect bank / bKash details', 'Accounts', 5], ['Assign assets', 'IT', 2],
      ['Create email and accounts', 'IT', 1], ['Department introduction', 'Manager', 7], ['Probation end reminder', 'HR', 90],
    ];
    for (const [title, owner, offset] of template) {
      const d = new Date(joining + 'T00:00:00Z');
      d.setUTCDate(d.getUTCDate() + offset);
      run('INSERT INTO onboarding_tasks (company_id, employee_id, title, owner, due_date, done, created_at) VALUES (?,?,?,?,?,0,?)',
        cid, r.id, title, owner, d.toISOString().slice(0, 10), nowIso());
    }
    run("UPDATE applicants SET status = 'Hired' WHERE id = ?", id);
    audit(cid, user.sub, 'applicant.hire', 'applicant', id, { employee_id: r.id });
    return r.id;
  });
  return c.json({ ok: true, employee_id: empId });
});

// ---------- Reports ----------
const DATASETS = {
  employee: {
    columns: ['code', 'name', 'email', 'phone', 'department_name', 'designation_name', 'branch_name', 'joining_date', 'employment_type', 'status', 'basic_salary_minor'],
    sql: `SELECT e.code, e.name, e.email, e.phone, d.name AS department_name, g.name AS designation_name,
            b.name AS branch_name, e.joining_date, e.employment_type, e.status, e.basic_salary_minor
          FROM employees e LEFT JOIN departments d ON d.id = e.department_id
          LEFT JOIN designations g ON g.id = e.designation_id LEFT JOIN branches b ON b.id = e.branch_id
          WHERE e.company_id = ?`,
    filters: { status: 'e.status = ?', departmentId: 'e.department_id = ?', branchId: 'e.branch_id = ?' },
  },
  attendance: {
    columns: ['date', 'employee_name', 'employee_code', 'status', 'method', 'check_in', 'check_out', 'late_minutes', 'wfh', 'note'],
    sql: `SELECT a.date, e.name AS employee_name, e.code AS employee_code, a.status, a.method, a.check_in, a.check_out,
            a.late_minutes, a.wfh, a.note
          FROM attendance a JOIN employees e ON e.id = a.employee_id WHERE a.company_id = ?`,
    filters: { month: 'a.date LIKE ?', status: 'a.status = ?' },
  },
  leave: {
    columns: ['employee_name', 'leave_type_name', 'from_date', 'to_date', 'days', 'status', 'reason'],
    sql: `SELECT e.name AS employee_name, lt.name AS leave_type_name, lr.from_date, lr.to_date, lr.days, lr.status, lr.reason
          FROM leave_requests lr JOIN employees e ON e.id = lr.employee_id JOIN leave_types lt ON lt.id = lr.leave_type_id
          WHERE lr.company_id = ?`,
    filters: { status: 'lr.status = ?', month: 'lr.from_date LIKE ?' },
  },
  payroll: {
    columns: ['month', 'employee_name', 'employee_code', 'basic', 'house_rent', 'medical', 'transport', 'other_allowance', 'overtime', 'monthly_bonus', 'gross', 'absent_deduction', 'advance_deduction', 'loan_deduction', 'tax', 'pf_employee', 'other_deduction', 'net'],
    sql: `SELECT r.month, e.name AS employee_name, e.code AS employee_code, i.basic, i.house_rent, i.medical, i.transport,
            i.other_allowance, i.overtime, i.monthly_bonus, i.gross, i.absent_deduction, i.advance_deduction, i.loan_deduction,
            i.tax, i.pf_employee, i.other_deduction, i.net
          FROM payroll_items i JOIN payroll_runs r ON r.id = i.run_id JOIN employees e ON e.id = i.employee_id
          WHERE i.company_id = ?`,
    filters: { month: 'r.month = ?' },
  },
};

misc.post('/reports/run', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const b = await c.req.json().catch(() => ({}));
  const ds = DATASETS[b.type];
  if (!ds) return c.json({ error: 'Unknown report type' }, 400);
  if (b.type === 'payroll' && !['company_admin', 'accountant', 'hr_manager'].includes(user.role)) {
    return c.json({ error: 'Salary reports require explicit permission' }, 403);
  }
  let sql = ds.sql;
  const params = [cid];
  const filters = b.filters || {};
  for (const [k, v] of Object.entries(filters)) {
    if (v === undefined || v === null || v === '' || !ds.filters[k]) continue;
    sql += ` AND ${ds.filters[k]}`;
    params.push(k === 'month' ? `${v}%` : v);
  }
  const sort = b.sort && ds.columns.includes(b.sort.column) ? b.sort.column : null;
  const dir = b.sort?.dir === 'desc' ? 'DESC' : 'ASC';
  if (sort) sql += ` ORDER BY ${sort} ${dir}`;
  const rows = all(sql, ...params);
  const wanted = Array.isArray(b.columns) && b.columns.length ? b.columns.filter((col) => ds.columns.includes(col)) : ds.columns;
  const out = rows.map((r) => {
    const o = {};
    for (const col of wanted) o[col] = r[col];
    return o;
  });
  return c.json({ type: b.type, columns: wanted, rowCount: out.length, rows: out });
});

misc.get('/saved-reports', (c) => {
  const cid = c.get('companyId');
  return c.json(all('SELECT * FROM saved_reports WHERE company_id = ? ORDER BY id DESC', cid));
});

misc.post('/saved-reports', async (c) => {
  const cid = c.get('companyId');
  const b = await c.req.json().catch(() => ({}));
  if (!b.name || !b.config) return c.json({ error: 'Name and config are required' }, 400);
  const r = run('INSERT INTO saved_reports (company_id, name, config_json, created_by, created_at) VALUES (?,?,?,?,?)',
    cid, b.name, JSON.stringify(b.config), c.get('user').sub, nowIso());
  return c.json(get('SELECT * FROM saved_reports WHERE id = ?', r.id));
});

misc.delete('/saved-reports/:id', (c) => {
  const cid = c.get('companyId');
  const id = Number(c.req.param('id'));
  run('DELETE FROM saved_reports WHERE id = ? AND company_id = ?', id, cid);
  return c.json({ ok: true });
});

// ---------- Dashboard ----------
misc.get('/dashboard', (c) => {
  const cid = c.get('companyId');
  const today = dhakaDate();
  const month = dhakaMonth();
  const total = get('SELECT COUNT(*) AS n FROM employees WHERE company_id = ? AND deleted_at IS NULL', cid).n;
  const active = get("SELECT COUNT(*) AS n FROM employees WHERE company_id = ? AND deleted_at IS NULL AND status = 'Active'", cid).n;
  const resigned = get("SELECT COUNT(*) AS n FROM employees WHERE company_id = ? AND deleted_at IS NULL AND status = 'Resigned'", cid).n;
  const presentToday = get("SELECT COUNT(*) AS n FROM attendance WHERE company_id = ? AND date = ? AND status = 'Present'", cid, today).n;
  const leaveToday = get("SELECT COUNT(*) AS n FROM attendance WHERE company_id = ? AND date = ? AND status = 'Leave'", cid, today).n;
  const wfhToday = get("SELECT COUNT(*) AS n FROM attendance WHERE company_id = ? AND date = ? AND status = 'WFH'", cid, today).n;
  const lateToday = get("SELECT COUNT(*) AS n FROM attendance WHERE company_id = ? AND date = ? AND late_minutes > 0", cid, today).n;
  const pendingApprovals =
    get("SELECT COUNT(*) AS n FROM leave_requests WHERE company_id = ? AND status = 'Pending'", cid).n +
    get("SELECT COUNT(*) AS n FROM attendance_corrections WHERE company_id = ? AND status = 'Pending'", cid).n +
    get("SELECT COUNT(*) AS n FROM expense_requests WHERE company_id = ? AND status = 'Pending'", cid).n +
    get("SELECT COUNT(*) AS n FROM advance_salaries WHERE company_id = ? AND status = 'Pending'", cid).n +
    get("SELECT COUNT(*) AS n FROM employee_loans WHERE company_id = ? AND status = 'Pending'", cid).n +
    get("SELECT COUNT(*) AS n FROM bonuses WHERE company_id = ? AND status = 'Pending'", cid).n;
  const openTickets = get("SELECT COUNT(*) AS n FROM tickets WHERE company_id = ? AND status != 'Resolved'", cid).n;
  const lastRun = get('SELECT * FROM payroll_runs WHERE company_id = ? ORDER BY month DESC LIMIT 1', cid);
  const headcount = all(`SELECT COALESCE(d.name, 'Unassigned') AS name, COUNT(e.id) AS count
    FROM employees e LEFT JOIN departments d ON d.id = e.department_id
    WHERE e.company_id = ? AND e.deleted_at IS NULL AND e.status != 'Resigned' GROUP BY e.department_id ORDER BY count DESC`, cid);
  const trend = all(`SELECT date,
      SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present,
      SUM(CASE WHEN status = 'Leave' THEN 1 ELSE 0 END) AS leave,
      SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent
    FROM attendance WHERE company_id = ? AND date >= date(?, '-6 day') AND date <= ? GROUP BY date ORDER BY date`, cid, today, today);
  const notices = all('SELECT id, title, important, created_at FROM notices WHERE company_id = ? ORDER BY id DESC LIMIT 3', cid);
  const mm = month.slice(5, 7);
  const celebrationRows = all('SELECT name, date_of_birth, joining_date FROM employees WHERE company_id = ? AND deleted_at IS NULL AND (date_of_birth LIKE ? OR joining_date LIKE ?)', cid, `%-${mm}-%`, `%-${mm}-%`);

  // ---- Company money summary (this month, approved records only) ----
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-31`;
  const payrollMonth = get(`SELECT COALESCE(SUM(i.gross),0) AS gross, COALESCE(SUM(i.net),0) AS net, COUNT(i.id) AS n
    FROM payroll_items i JOIN payroll_runs r ON r.id = i.run_id WHERE i.company_id = ? AND r.month = ?`, cid, month);
  const bonusMonth = get("SELECT COALESCE(SUM(amount_minor),0) AS s FROM bonuses WHERE company_id = ? AND month = ? AND status = 'Approved'", cid, month).s;
  const bonusPending = get("SELECT COUNT(*) AS n FROM bonuses WHERE company_id = ? AND month = ? AND status = 'Pending'", cid, month).n;
  const expenseMonth = get("SELECT COALESCE(SUM(amount_minor),0) AS s FROM expense_requests WHERE company_id = ? AND status = 'Approved' AND expense_date >= ? AND expense_date <= ?", cid, monthStart, monthEnd).s;
  const expenseToday = get("SELECT COALESCE(SUM(amount_minor),0) AS s FROM expense_requests WHERE company_id = ? AND status = 'Approved' AND expense_date = ?", cid, today).s;
  const expensePending = get("SELECT COUNT(*) AS n FROM expense_requests WHERE company_id = ? AND status = 'Pending'", cid).n;

  // ---- Daily office expense bars for the current month ----
  const [yy, mmn] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(yy, mmn, 0)).getUTCDate();
  const expenseByDay = all("SELECT expense_date AS d, COALESCE(SUM(amount_minor),0) AS s FROM expense_requests WHERE company_id = ? AND status = 'Approved' AND expense_date >= ? AND expense_date <= ? GROUP BY expense_date", cid, monthStart, monthEnd);
  const dayMap = new Map(expenseByDay.map((r) => [r.d, Number(r.s || 0)]));
  const dailyExpense = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${month}-${String(d).padStart(2, '0')}`;
    dailyExpense.push({ date: ds, day: d, amount_minor: dayMap.get(ds) || 0 });
  }

  // ---- Headcount by branch, then by department ----
  const hcRows = all(`SELECT e.branch_id, COALESCE(b.name, 'Unassigned') AS branch_name, e.department_id,
      COALESCE(d.name, 'Unassigned') AS department_name, COUNT(e.id) AS count
    FROM employees e LEFT JOIN branches b ON b.id = e.branch_id LEFT JOIN departments d ON d.id = e.department_id
    WHERE e.company_id = ? AND e.deleted_at IS NULL AND e.status != 'Resigned'
    GROUP BY e.branch_id, e.department_id ORDER BY branch_name, count DESC`, cid);
  const branchMap = new Map();
  for (const row of hcRows) {
    const key = row.branch_id ?? 0;
    if (!branchMap.has(key)) branchMap.set(key, { branch_id: row.branch_id, branch_name: row.branch_name, total: 0, departments: [] });
    const br = branchMap.get(key);
    br.total += Number(row.count);
    br.departments.push({ department_id: row.department_id, name: row.department_name, count: Number(row.count) });
  }
  const headcountByBranch = [...branchMap.values()];

  return c.json({
    month, today,
    employees: { total, active, resigned },
    todayAttendance: { present: presentToday, leave: leaveToday, wfh: wfhToday, late: lateToday },
    pendingApprovals, openTickets,
    payroll: lastRun ? { month: lastRun.month, status: lastRun.status, totalNet: get('SELECT COALESCE(SUM(net),0) AS s FROM payroll_items WHERE run_id = ?', lastRun.id).s } : null,
    finance: {
      month,
      salaryGrossMinor: Number(payrollMonth.gross || 0),
      salaryNetMinor: Number(payrollMonth.net || 0),
      salaryEmployees: Number(payrollMonth.n || 0),
      bonusApprovedMinor: Number(bonusMonth || 0),
      bonusPendingCount: Number(bonusPending || 0),
      expenseApprovedMinor: Number(expenseMonth || 0),
      expenseTodayMinor: Number(expenseToday || 0),
      expensePendingCount: Number(expensePending || 0),
    },
    dailyExpense, headcountByBranch,
    headcount, trend, notices, celebrations: celebrationRows.length,
  });
});

export default misc;

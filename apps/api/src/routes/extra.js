import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { nowIso, audit, toMinor, dhakaDate, dhakaMonth, getSetting, csvResponse } from '../util.js';
import { hashPassword, canApprove, isOwnerRole, employeeForUser } from '../auth.js';
import { notify, notifyEmployee } from '../notify.js';

const extra = new Hono();

const OWNER_ROLES = ['ceo', 'company_admin', 'superadmin'];
const SALARY_ROLES = ['ceo', 'company_admin', 'superadmin', 'accountant', 'hr_manager'];

function daysBetween(a, b) {
  return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
}
function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ============================================================
// Notifications
// ============================================================
extra.get('/notifications', (c) => {
  const cid = c.get('companyId');
  const uid = c.get('user').sub;
  const rows = all('SELECT * FROM notifications WHERE company_id = ? AND user_id = ? ORDER BY id DESC LIMIT 50', cid, uid);
  const unread = get('SELECT COUNT(*) AS n FROM notifications WHERE company_id = ? AND user_id = ? AND read_at IS NULL', cid, uid).n;
  return c.json({ unread, rows });
});

extra.post('/notifications/read-all', (c) => {
  const cid = c.get('companyId');
  const uid = c.get('user').sub;
  run('UPDATE notifications SET read_at = ? WHERE company_id = ? AND user_id = ? AND read_at IS NULL', nowIso(), cid, uid);
  return c.json({ ok: true });
});

extra.post('/notifications/:id/read', (c) => {
  const cid = c.get('companyId');
  const uid = c.get('user').sub;
  const id = Number(c.req.param('id'));
  run('UPDATE notifications SET read_at = ? WHERE id = ? AND company_id = ? AND user_id = ? AND read_at IS NULL', nowIso(), id, cid, uid);
  return c.json({ ok: true });
});

// Message outbox (email/SMS log). Admin only.
extra.get('/outbox', (c) => {
  const cid = c.get('companyId');
  if (!canApprove(c.get('user').role)) return c.json({ error: 'Not allowed' }, 403);
  return c.json(all('SELECT * FROM outbox WHERE company_id = ? ORDER BY id DESC LIMIT 100', cid));
});

// ============================================================
// Global search
// ============================================================
extra.get('/search', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const q = (c.req.query('q') || '').trim();
  if (!q) return c.json({ q: '', employees: [], notices: [], tickets: [], jobs: [] });
  const like = `%${q}%`;
  const employees = all(`SELECT e.id, e.name, e.code, e.email, g.name AS designation_name, d.name AS department_name
    FROM employees e LEFT JOIN designations g ON g.id = e.designation_id LEFT JOIN departments d ON d.id = e.department_id
    WHERE e.company_id = ? AND e.deleted_at IS NULL
      AND (e.name LIKE ? OR e.code LIKE ? OR e.email LIKE ? OR e.phone LIKE ? OR g.name LIKE ?)
    ORDER BY e.name LIMIT 8`, cid, like, like, like, like, like);
  const notices = all(`SELECT id, title, created_at FROM notices WHERE company_id = ? AND deleted_at IS NULL AND (title LIKE ? OR body LIKE ?) ORDER BY id DESC LIMIT 5`, cid, like, like);
  const emp = employeeForUser(user);
  const admin = canApprove(user.role);
  const tickets = admin
    ? all(`SELECT id, subject, status, category FROM tickets WHERE company_id = ? AND deleted_at IS NULL AND (subject LIKE ? OR body LIKE ?) ORDER BY id DESC LIMIT 5`, cid, like, like)
    : all(`SELECT id, subject, status, category FROM tickets WHERE company_id = ? AND employee_id = ? AND deleted_at IS NULL AND (subject LIKE ? OR body LIKE ?) ORDER BY id DESC LIMIT 5`, cid, emp?.id || 0, like, like);
  const jobs = admin ? all(`SELECT j.id, j.title, COALESCE(d.name, '') AS department, j.status FROM jobs j
    LEFT JOIN departments d ON d.id = j.department_id
    WHERE j.company_id = ? AND j.deleted_at IS NULL AND (j.title LIKE ? OR d.name LIKE ?) ORDER BY j.id DESC LIMIT 5`, cid, like, like) : [];
  return c.json({ q, employees, notices, tickets, jobs });
});

// ============================================================
// Org chart
// ============================================================
extra.get('/org-chart', (c) => {
  const cid = c.get('companyId');
  const depts = all('SELECT id, name FROM departments WHERE company_id = ? AND deleted_at IS NULL ORDER BY id', cid);
  const desigs = all('SELECT id, name FROM designations WHERE company_id = ? AND deleted_at IS NULL ORDER BY id', cid);
  const emps = all(`SELECT e.id, e.name, e.code, e.department_id, e.designation_id, g.name AS designation_name,
      b.name AS branch_name, e.status
    FROM employees e LEFT JOIN designations g ON g.id = e.designation_id LEFT JOIN branches b ON b.id = e.branch_id
    WHERE e.company_id = ? AND e.deleted_at IS NULL AND e.status != 'Resigned' ORDER BY e.name`, cid);
  const out = depts.map((d) => {
    const myEmps = emps.filter((e) => e.department_id === d.id);
    const myDesigs = desigs.filter((g) => myEmps.some((e) => e.designation_id === g.id));
    const groups = [];
    for (const g of myDesigs) {
      const list = myEmps.filter((e) => e.designation_id === g.id).map((e) => ({ id: e.id, name: e.name, code: e.code, branch_name: e.branch_name, status: e.status }));
      if (list.length) groups.push({ id: g.id, name: g.name, employees: list });
    }
    const known = new Set(groups.map((g) => g.id));
    const others = myEmps.filter((e) => !e.designation_id || !known.has(e.designation_id)).map((e) => ({ id: e.id, name: e.name, code: e.code, branch_name: e.branch_name, status: e.status }));
    if (others.length) groups.push({ id: null, name: 'Other', employees: others });
    return { id: d.id, name: d.name, total: myEmps.length, designations: groups };
  });
  const unassigned = emps.filter((e) => !e.department_id).map((e) => ({ id: e.id, name: e.name, code: e.code, branch_name: e.branch_name, status: e.status }));
  if (unassigned.length) out.push({ id: null, name: 'Unassigned', total: unassigned.length, designations: [{ id: null, name: '—', employees: unassigned }] });
  return c.json({ departments: out, total: emps.length });
});

// ============================================================
// Probation reminders + confirmation
// ============================================================
extra.get('/probations', (c) => {
  const cid = c.get('companyId');
  if (!canApprove(c.get('user').role)) return c.json({ error: 'Not allowed' }, 403);
  const today = dhakaDate();
  const rows = all(`SELECT e.id, e.code, e.name, e.email, e.joining_date, e.permanent, e.status,
      g.name AS designation_name, d.name AS department_name
    FROM employees e LEFT JOIN designations g ON g.id = e.designation_id LEFT JOIN departments d ON d.id = e.department_id
    WHERE e.company_id = ? AND e.deleted_at IS NULL AND e.status = 'Active' AND COALESCE(e.permanent, 0) = 0
    ORDER BY e.joining_date`, cid);
  return c.json(rows.map((r) => {
    const end = r.joining_date ? addDays(r.joining_date, 90) : null;
    const daysLeft = end ? daysBetween(today, end) : null;
    return { ...r, probation_end: end, days_left: daysLeft, due: daysLeft !== null && daysLeft <= 30 };
  }));
});

extra.post('/employees/:id/confirm-probation', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const emp = get('SELECT * FROM employees WHERE id = ? AND company_id = ? AND deleted_at IS NULL', id, cid);
  if (!emp) return c.json({ error: 'Employee not found' }, 404);
  run('UPDATE employees SET permanent = 1 WHERE id = ?', id);
  run(`INSERT INTO employee_history (company_id, employee_id, kind, note, effective_date, created_by, created_at)
    VALUES (?,?,?,?,?,?,?)`, cid, id, 'Confirmation', 'Probation confirmed', dhakaDate(), user.sub, nowIso());
  audit(cid, user.sub, 'employee.confirmProbation', 'employee', id, { name: emp.name });
  notifyEmployee(cid, id, { type: 'hr', title: 'Probation confirmed', body: 'Your employment is now permanent.', link: '/app' });
  return c.json({ ok: true });
});

// ============================================================
// Training records
// ============================================================
extra.get('/trainings', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const emp = employeeForUser(user);
  const admin = canApprove(user.role);
  return c.json(admin
    ? all(`SELECT t.*, COALESCE(e.name, '—') AS employee_name, e.code AS employee_code FROM trainings t
        LEFT JOIN employees e ON e.id = t.employee_id WHERE t.company_id = ? ORDER BY t.id DESC LIMIT 300`, cid)
    : all(`SELECT t.*, e.name AS employee_name, e.code AS employee_code FROM trainings t
        JOIN employees e ON e.id = t.employee_id WHERE t.company_id = ? AND t.employee_id = ? ORDER BY t.id DESC`, cid, emp?.id || 0));
});

extra.post('/trainings', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json().catch(() => ({}));
  if (!b.title || !b.employee_id) return c.json({ error: 'Employee and title are required' }, 400);
  if (!get('SELECT id FROM employees WHERE id = ? AND company_id = ? AND deleted_at IS NULL', Number(b.employee_id), cid)) {
    return c.json({ error: 'Employee not found' }, 404);
  }
  const r = run(`INSERT INTO trainings (company_id, employee_id, title, provider, start_date, end_date, hours, status, certificate_no, note, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    cid, Number(b.employee_id), b.title, b.provider || null, b.start_date || null, b.end_date || null,
    Number(b.hours || 0), b.status || 'Planned', b.certificate_no || null, b.note || null, nowIso());
  audit(cid, user.sub, 'training.create', 'training', r.id, { title: b.title });
  notifyEmployee(cid, Number(b.employee_id), { type: 'hr', title: 'New training record', body: b.title, link: '/app/trainings' });
  return c.json(get('SELECT * FROM trainings WHERE id = ?', r.id));
});

extra.patch('/trainings/:id', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const row = get('SELECT * FROM trainings WHERE id = ? AND company_id = ?', id, cid);
  if (!row) return c.json({ error: 'Training not found' }, 404);
  const b = await c.req.json().catch(() => ({}));
  const map = { title: 'title', provider: 'provider', start_date: 'start_date', end_date: 'end_date', status: 'status', certificate_no: 'certificate_no', note: 'note' };
  const sets = []; const vals = [];
  for (const [k, col] of Object.entries(map)) if (b[k] !== undefined) { sets.push(`${col} = ?`); vals.push(b[k] || null); }
  if (b.hours !== undefined) { sets.push('hours = ?'); vals.push(Number(b.hours || 0)); }
  if (sets.length) run(`UPDATE trainings SET ${sets.join(', ')} WHERE id = ? AND company_id = ?`, ...vals, id, cid);
  audit(cid, user.sub, 'training.update', 'training', id, null);
  return c.json(get('SELECT * FROM trainings WHERE id = ?', id));
});

extra.delete('/trainings/:id', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  run('DELETE FROM trainings WHERE id = ? AND company_id = ?', id, cid);
  audit(cid, user.sub, 'training.delete', 'training', id, null);
  return c.json({ ok: true });
});

// ============================================================
// Employee CSV export / import
// ============================================================
const EMP_CSV_HEADERS = [
  'name', 'code', 'email', 'phone', 'department', 'designation', 'branch', 'joining_date', 'employment_type',
  'status', 'basic_salary', 'house_rent', 'medical', 'transport', 'other_allowance', 'blood_group', 'date_of_birth',
];

extra.get('/employees/export', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const rows = all(`SELECT e.*, d.name AS department_name, g.name AS designation_name, b.name AS branch_name
    FROM employees e LEFT JOIN departments d ON d.id = e.department_id
    LEFT JOIN designations g ON g.id = e.designation_id LEFT JOIN branches b ON b.id = e.branch_id
    WHERE e.company_id = ? AND e.deleted_at IS NULL ORDER BY e.id`, cid);
  const out = rows.map((r) => [
    r.name, r.code, r.email || '', r.phone || '', r.department_name || '', r.designation_name || '', r.branch_name || '',
    r.joining_date || '', r.employment_type || '', r.status || '',
    (r.basic_salary_minor / 100).toFixed(2), (r.house_rent_minor / 100).toFixed(2), (r.medical_minor / 100).toFixed(2),
    (r.transport_minor / 100).toFixed(2), (r.other_allowance_minor / 100).toFixed(2), r.blood_group || '', r.date_of_birth || '',
  ]);
  return csvResponse(c, EMP_CSV_HEADERS, out, 'employees.csv');
});

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  const s = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((x) => String(x).trim() !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((x) => String(x).trim() !== '')) rows.push(row);
  return rows;
}

function orgId(cid, table, name) {
  const nm = String(name || '').trim();
  if (!nm) return null;
  let row = get(`SELECT id FROM ${table} WHERE company_id = ? AND lower(name) = lower(?) AND deleted_at IS NULL`, cid, nm);
  if (!row) row = { id: run(`INSERT INTO ${table} (company_id, name) VALUES (?,?)`, cid, nm).id };
  return row.id;
}

extra.post('/employees/import', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json().catch(() => ({}));
  const rows = parseCsv(b.csv || '');
  if (!rows.length) return c.json({ error: 'CSV is empty' }, 400);

  const norm = (x) => String(x || '').trim().toLowerCase().replace(/\s+/g, '_');
  const headerRow = rows[0].map(norm);
  let header = headerRow;
  let dataRows = rows.slice(1);
  if (!headerRow.includes('name')) { header = EMP_CSV_HEADERS; dataRows = rows; }
  const idx = {};
  header.forEach((h, i) => { idx[h] = i; });
  if (idx.name === undefined) return c.json({ error: 'CSV needs a "name" column' }, 400);

  const created = [];
  const skipped = [];
  let seq = get('SELECT COUNT(*) AS n FROM employees WHERE company_id = ?', cid).n;
  for (let i = 0; i < dataRows.length; i++) {
    const r = dataRows[i];
    const val = (key) => { const k = idx[key]; return k === undefined ? '' : String(r[k] ?? '').trim(); };
    const name = val('name');
    if (!name) { skipped.push({ row: i + 2, reason: 'Missing name' }); continue; }
    const email = val('email').toLowerCase();
    let code = val('code');
    if (!code) { seq++; code = `EMP-${String(seq).padStart(4, '0')}`; }
    else seq++;
    if (get('SELECT id FROM employees WHERE company_id = ? AND code = ?', cid, code)) {
      skipped.push({ row: i + 2, name, reason: `Duplicate code ${code}` }); continue;
    }
    if (email && get('SELECT id FROM employees WHERE company_id = ? AND lower(email) = ? AND deleted_at IS NULL', cid, email)) {
      skipped.push({ row: i + 2, name, reason: `Duplicate email ${email}` }); continue;
    }
    try {
      const empId = tx(() => {
        const deptId = orgId(cid, 'departments', val('department'));
        const desigId = orgId(cid, 'designations', val('designation'));
        const branchId = orgId(cid, 'branches', val('branch'));
        const joining = val('joining_date') || dhakaDate();
        const permanent = b.permanent ? 1 : 1;
        const res = run(`INSERT INTO employees (company_id, code, name, email, phone, department_id, designation_id, branch_id,
            joining_date, date_of_birth, employment_type, status, basic_salary_minor, house_rent_minor, medical_minor,
            transport_minor, other_allowance_minor, blood_group, permanent, created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          cid, code, name, email || null, val('phone') || null, deptId, desigId, branchId,
          joining, val('date_of_birth') || null, val('employment_type') || 'full_time', val('status') || 'Active',
          toMinor(val('basic_salary')), toMinor(val('house_rent')), toMinor(val('medical')),
          toMinor(val('transport')), toMinor(val('other_allowance')), val('blood_group') || null, permanent, nowIso());
        const id = res.id;
        // Create a login when an email is given and not already used.
        if (email && !get('SELECT id FROM users WHERE lower(email) = ?', email)) {
          const u = run("INSERT INTO users (company_id, name, email, password_hash, role, status, employee_id, created_at) VALUES (?,?,?,?,?,?,?,?)",
            cid, name, email, hashPassword(b.default_password || 'emp123'), 'employee', 'active', id, nowIso());
          run('UPDATE employees SET user_id = ? WHERE id = ?', u.id, id);
        }
        audit(cid, user.sub, 'employee.import', 'employee', id, { name, code });
        return id;
      });
      created.push({ id: empId, name, code });
    } catch (e) {
      skipped.push({ row: i + 2, name, reason: e.message });
    }
  }
  return c.json({ created: created.length, skipped, rows: created });
});

// ============================================================
// Yearly tax certificate (per employee, from paid payroll runs)
// ============================================================
extra.get('/payroll/tax-certificate', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!SALARY_ROLES.includes(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const year = (c.req.query('year') || dhakaDate().slice(0, 4)).slice(0, 4);
  const rows = all(`SELECT e.id AS employee_id, e.code, e.name, g.name AS designation_name, d.name AS department_name,
      COUNT(i.id) AS months, COALESCE(SUM(i.gross),0) AS gross, COALESCE(SUM(i.tax),0) AS tax,
      COALESCE(SUM(i.pf_employee),0) AS pf, COALESCE(SUM(i.net),0) AS net
    FROM payroll_items i JOIN payroll_runs r ON r.id = i.run_id
    JOIN employees e ON e.id = i.employee_id
    LEFT JOIN designations g ON g.id = e.designation_id LEFT JOIN departments d ON d.id = e.department_id
    WHERE i.company_id = ? AND r.status = 'Paid' AND r.month LIKE ?
    GROUP BY e.id ORDER BY e.name`, cid, `${year}-%`);
  const totals = rows.reduce((a, r) => ({
    gross: a.gross + Number(r.gross), tax: a.tax + Number(r.tax), pf: a.pf + Number(r.pf), net: a.net + Number(r.net),
  }), { gross: 0, tax: 0, pf: 0, net: 0 });
  const profile = getSetting(cid, 'companyProfile', {});
  return c.json({ year, company: profile, rows, totals });
});

// ============================================================
// Backup & restore (company data, JSON)
// ============================================================
const BACKUP_TABLES = [
  'users', 'branches', 'departments', 'designations', 'shifts', 'leave_types', 'holidays',
  'employees', 'employee_history', 'employee_custom_fields', 'employee_custom_values', 'employee_documents',
  'attendance', 'attendance_corrections', 'leave_balances', 'leave_requests',
  'payroll_runs', 'payroll_items', 'advance_salaries', 'employee_loans',
  'daily_reports', 'daily_report_ratings', 'bonuses', 'notices', 'notice_reads',
  'expense_requests', 'jobs', 'applicants', 'onboarding_tasks', 'performance_reviews',
  'assets', 'recognitions', 'enps_surveys', 'enps_responses', 'tickets', 'ticket_replies',
  'saved_reports', 'settings', 'trainings', 'notifications', 'outbox',
];
// Same list, children before parents for safe inserts (parents first when inserting).
const RESTORE_ORDER = [
  'branches', 'departments', 'designations', 'shifts', 'leave_types', 'holidays',
  'employees', 'employee_custom_fields',
  'employee_history', 'employee_custom_values', 'employee_documents',
  'attendance', 'attendance_corrections', 'leave_balances', 'leave_requests',
  'payroll_runs', 'payroll_items', 'advance_salaries', 'employee_loans',
  'daily_reports', 'daily_report_ratings', 'bonuses', 'notices', 'notice_reads',
  'expense_requests', 'jobs', 'applicants', 'onboarding_tasks', 'performance_reviews',
  'assets', 'recognitions', 'enps_surveys', 'enps_responses', 'tickets', 'ticket_replies',
  'saved_reports', 'settings', 'trainings', 'notifications', 'outbox', 'users',
];

extra.get('/system/backup', (c) => {
  const cid = c.get('companyId');
  if (!isOwnerRole(c.get('user').role)) return c.json({ error: 'Only owner/admin can download a backup' }, 403);
  const company = get('SELECT id, name, slug, created_at FROM companies WHERE id = ?', cid);
  const tables = {};
  for (const t of BACKUP_TABLES) {
    try { tables[t] = all(`SELECT * FROM ${t} WHERE company_id = ?`, cid); } catch { tables[t] = []; }
  }
  const payload = { format: 'shunno-hrm-backup-v1', exported_at: nowIso(), company, tables };
  c.header('Content-Disposition', `attachment; filename="shunno-hrm-backup-${company?.slug || cid}-${dhakaDate()}.json"`);
  return c.json(payload);
});

extra.post('/system/restore', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!isOwnerRole(user.role)) return c.json({ error: 'Only owner/admin can restore a backup' }, 403);
  const b = await c.req.json().catch(() => ({}));
  const data = b.data;
  if (!data || data.format !== 'shunno-hrm-backup-v1' || !data.tables) return c.json({ error: 'Invalid backup file' }, 400);
  if (!b.confirm) return c.json({ error: 'Restore needs confirmation' }, 400);
  const counts = {};
  try {
    tx(() => {
      // Delete current company data (children first).
      for (const t of [...RESTORE_ORDER].reverse()) {
        if (!data.tables[t]) continue;
        try { run(`DELETE FROM ${t} WHERE company_id = ?`, cid); } catch {}
      }
      // Insert backup rows (parents first), forcing this company id.
      for (const t of RESTORE_ORDER) {
        const rows = data.tables[t];
        if (!Array.isArray(rows) || !rows.length) continue;
        let n = 0;
        for (const row of rows) {
          const obj = { ...row, company_id: cid };
          const cols = Object.keys(obj);
          const sql = `INSERT OR REPLACE INTO ${t} (${cols.map((x) => `"${x}"`).join(',')}) VALUES (${cols.map(() => '?').join(',')})`;
          run(sql, ...cols.map((k) => obj[k]));
          n++;
        }
        counts[t] = n;
      }
      audit(cid, user.sub, 'system.restore', 'company', cid, { exported_at: data.exported_at || null });
    });
  } catch (e) {
    return c.json({ error: 'Restore failed: ' + e.message }, 400);
  }
  return c.json({ ok: true, restored: counts });
});

// ============================================================
// Built-in assistant (rule based, reads data only, never approves)
// ============================================================
extra.post('/assistant/chat', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const b = await c.req.json().catch(() => ({}));
  const msg = String(b.message || '').trim();
  const m = msg.toLowerCase();
  const emp = employeeForUser(user);
  const admin = canApprove(user.role);
  const money = (v) => 'BDT ' + (Number(v || 0) / 100).toLocaleString('en-US', { maximumFractionDigits: 0 });
  const has = (...words) => words.some((w) => m.includes(w));
  let reply = '';

  try {
    if (has('approve', 'approval') && !admin) {
      reply = 'I never approve leave, money or payroll. Only management can do that from the Approvals page. I can show your own request status instead.';
    } else if (has('leave', 'chuti', 'chhuti', 'ছুটি', 'balance')) {
      if (emp) {
        const year = dhakaDate().slice(0, 4);
        const types = all('SELECT * FROM leave_types WHERE company_id = ? AND deleted_at IS NULL', cid);
        const parts = [];
        for (const t of types) {
          const bal = get('SELECT allocated, used FROM leave_balances WHERE company_id = ? AND employee_id = ? AND leave_type_id = ? AND year = ?', cid, emp.id, t.id, year);
          if (bal) parts.push(`${t.name}: ${bal.allocated - bal.used} of ${bal.allocated} day(s) left`);
        }
        reply = parts.length ? `Your leave balance (${year}):\n• ` + parts.join('\n• ') : 'No leave balance records yet. Apply from the Leave page.';
        const pend = get("SELECT COUNT(*) AS n FROM leave_requests WHERE company_id = ? AND employee_id = ? AND status = 'Pending'", cid, emp.id).n;
        if (pend) reply += `\nYou have ${pend} pending leave request(s).`;
      } else {
        const p = get("SELECT COUNT(*) AS n FROM leave_requests WHERE company_id = ? AND status = 'Pending'", cid).n;
        reply = `There are ${p} pending leave request(s). Open Approvals to review them.`;
      }
    } else if (has('salary', 'payslip', 'pay slip', 'beton', 'বেতন', 'payroll')) {
      if (emp) {
        const last = get(`SELECT i.*, r.month FROM payroll_items i JOIN payroll_runs r ON r.id = i.run_id
          WHERE i.company_id = ? AND i.employee_id = ? AND r.status = 'Paid' ORDER BY r.month DESC LIMIT 1`, cid, emp.id);
        reply = last
          ? `Your last paid salary is ${last.month}: gross ${money(last.gross)}, deductions ${money(last.gross - last.net)}, net ${money(last.net)}. Full payslip is on the Payroll page (Print / Save as PDF).`
          : 'No paid payslip found yet.';
      } else {
        const runRow = get('SELECT * FROM payroll_runs WHERE company_id = ? ORDER BY month DESC LIMIT 1', cid);
        if (!runRow) reply = 'No payroll run exists yet.';
        else {
          const t = get('SELECT COALESCE(SUM(net),0) AS net, COUNT(*) AS n FROM payroll_items WHERE run_id = ?', runRow.id);
          reply = `Latest payroll: ${runRow.month}, status ${runRow.status}, ${t.n} employee(s), total net ${money(t.net)}.`;
        }
      }
    } else if (has('attendance', 'present', 'hajira', 'হাজিরা', 'late')) {
      const today = dhakaDate();
      if (emp) {
        const a = get('SELECT status, check_in, check_out, late_minutes FROM attendance WHERE company_id = ? AND employee_id = ? AND date = ?', cid, emp.id, today);
        reply = a ? `Today (${today}): ${a.status}${a.check_in ? `, in ${a.check_in}` : ''}${a.check_out ? `, out ${a.check_out}` : ''}${a.late_minutes ? `, late ${a.late_minutes} min` : ''}.` : `No attendance record for today (${today}) yet.`;
      } else {
        const p = get("SELECT COUNT(*) AS n FROM attendance WHERE company_id = ? AND date = ? AND status = 'Present'", cid, today).n;
        const l = get("SELECT COUNT(*) AS n FROM attendance WHERE company_id = ? AND date = ? AND status = 'Leave'", cid, today).n;
        reply = `Today (${today}): ${p} present, ${l} on leave.`;
      }
    } else if (has('bonus', 'eid', 'বোনাস')) {
      if (emp) {
        const list = all('SELECT month, kind, amount_minor, status FROM bonuses WHERE company_id = ? AND employee_id = ? ORDER BY id DESC LIMIT 5', cid, emp.id);
        reply = list.length
          ? 'Your recent bonuses:\n• ' + list.map((x) => `${x.month} ${x.kind === 'eid' ? 'Eid' : 'Monthly'} ${money(x.amount_minor)} (${x.status})`).join('\n• ')
          : 'No bonus records for you yet.';
      } else {
        const month = dhakaMonth();
        const s = get("SELECT COUNT(*) AS n, COALESCE(SUM(amount_minor),0) AS total FROM bonuses WHERE company_id = ? AND month = ? AND status = 'Approved'", cid, month);
        const p = get("SELECT COUNT(*) AS n FROM bonuses WHERE company_id = ? AND month = ? AND status = 'Pending'", cid, month).n;
        reply = `This month (${month}): approved bonus ${money(s.total)} for ${s.n} employee(s), ${p} pending approval.`;
      }
    } else if (has('pending', 'approval', 'approve')) {
      if (!admin) reply = 'Approvals are handled by management. You can see your own requests on the Approvals page.';
      else {
        const n =
          get("SELECT COUNT(*) AS n FROM leave_requests WHERE company_id = ? AND status = 'Pending'", cid).n +
          get("SELECT COUNT(*) AS n FROM attendance_corrections WHERE company_id = ? AND status = 'Pending'", cid).n +
          get("SELECT COUNT(*) AS n FROM expense_requests WHERE company_id = ? AND status = 'Pending'", cid).n +
          get("SELECT COUNT(*) AS n FROM advance_salaries WHERE company_id = ? AND status = 'Pending'", cid).n +
          get("SELECT COUNT(*) AS n FROM employee_loans WHERE company_id = ? AND status = 'Pending'", cid).n +
          get("SELECT COUNT(*) AS n FROM bonuses WHERE company_id = ? AND status = 'Pending'", cid).n;
        reply = `${n} item(s) are waiting for approval. I can not approve anything for you — please open the Approvals page and decide each item yourself.`;
      }
    } else if (has('employee', 'headcount', 'staff', 'কর্মী')) {
      const total = get("SELECT COUNT(*) AS n FROM employees WHERE company_id = ? AND deleted_at IS NULL AND status != 'Resigned'", cid).n;
      if (emp && !admin) {
        reply = `The company has ${total} active employees.`;
      } else {
        const depts = all(`SELECT COALESCE(d.name, 'Unassigned') AS name, COUNT(e.id) AS n FROM employees e
          LEFT JOIN departments d ON d.id = e.department_id
          WHERE e.company_id = ? AND e.deleted_at IS NULL AND e.status != 'Resigned' GROUP BY e.department_id ORDER BY n DESC`, cid);
        reply = `Active employees: ${total}.\n• ` + depts.map((d) => `${d.name}: ${d.n}`).join('\n• ');
      }
    } else if (has('holiday', 'chhuti', 'ছুটির')) {
      const rows = all('SELECT date, name FROM holidays WHERE company_id = ? AND date >= ? ORDER BY date LIMIT 4', cid, dhakaDate());
      reply = rows.length ? 'Upcoming holidays:\n• ' + rows.map((h) => `${h.date} — ${h.name}`).join('\n• ') : 'No upcoming holidays are listed in Settings.';
    } else if (has('notice', 'announcement', 'নোটিশ')) {
      const rows = all('SELECT title, created_at FROM notices WHERE company_id = ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 3', cid);
      reply = rows.length ? 'Latest notices:\n• ' + rows.map((n) => n.title).join('\n• ') : 'No notices yet.';
    } else if (has('ticket', 'help', 'problem', 'সমস্যা')) {
      const open = admin
        ? get("SELECT COUNT(*) AS n FROM tickets WHERE company_id = ? AND status != 'Resolved' AND deleted_at IS NULL", cid).n
        : get("SELECT COUNT(*) AS n FROM tickets WHERE company_id = ? AND status != 'Resolved' AND deleted_at IS NULL AND employee_id = ?", cid, emp?.id || 0).n;
      reply = `You have ${open} open support ticket(s). Create or reply from the Help Desk page.`;
    } else if (has('probation', 'confirm')) {
      const rows = all("SELECT name, joining_date FROM employees WHERE company_id = ? AND deleted_at IS NULL AND status = 'Active' AND COALESCE(permanent,0) = 0", cid);
      reply = rows.length
        ? `${rows.length} employee(s) are on probation: ${rows.map((r) => r.name).join(', ')}. Confirm them from the Employees page.`
        : 'No employee is on probation now.';
    } else {
      reply = 'I can answer questions about leave balance, salary / payslip, today\'s attendance, bonus, pending approvals, headcount, holidays and notices. I only read data; I never approve money, leave or payroll. Try: "my leave balance", "last payslip", "who is on probation?".';
    }
  } catch (e) {
    reply = 'Sorry, I could not read that data now.';
  }
  return c.json({
    reply,
    suggestions: ['My leave balance', 'Last payslip', 'Attendance today', 'Pending approvals', 'Headcount by department'],
  });
});

export default extra;

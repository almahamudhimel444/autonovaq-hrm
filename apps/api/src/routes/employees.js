import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { nowIso, audit, toMinor, dhakaDate, getSetting } from '../util.js';
import { hashPassword, employeeForUser } from '../auth.js';

const employees = new Hono();

const ONBOARD_TEMPLATE = [
  ['Submit documents', 'HR', 3],
  ['Sign offer / appointment letter', 'HR', 2],
  ['Collect bank / bKash details', 'Accounts', 5],
  ['Assign assets', 'IT', 2],
  ['Create email and accounts', 'IT', 1],
  ['Department introduction', 'Manager', 7],
  ['Probation end reminder', 'HR', 90],
];

function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function createOnboarding(cid, employeeId, joiningDate, userId) {
  for (const [title, owner, offset] of ONBOARD_TEMPLATE) {
    run(
      'INSERT INTO onboarding_tasks (company_id, employee_id, title, owner, due_date, done, created_at) VALUES (?,?,?,?,?,0,?)',
      cid, employeeId, title, owner, addDays(joiningDate, offset), nowIso()
    );
  }
}

employees.get('/employees', (c) => {
  const cid = c.get('companyId');
  const q = (c.req.query('q') || '').trim();
  const status = c.req.query('status');
  const dept = c.req.query('departmentId');
  const branch = c.req.query('branchId');
  let sql = `
    SELECT e.*, d.name AS department_name, g.name AS designation_name,
           b.name AS branch_name, s.name AS shift_name,
           (SELECT COUNT(*) FROM onboarding_tasks t WHERE t.employee_id = e.id AND t.done = 0) AS pending_tasks
    FROM employees e
    LEFT JOIN departments d ON d.id = e.department_id
    LEFT JOIN designations g ON g.id = e.designation_id
    LEFT JOIN branches b ON b.id = e.branch_id
    LEFT JOIN shifts s ON s.id = e.shift_id
    WHERE e.company_id = ?`;
  const params = [cid];
  if (q) { sql += ' AND (e.name LIKE ? OR e.code LIKE ? OR e.email LIKE ? OR e.phone LIKE ?)'; params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`); }
  if (status) { sql += ' AND e.status = ?'; params.push(status); }
  if (dept) { sql += ' AND e.department_id = ?'; params.push(Number(dept)); }
  if (branch) { sql += ' AND e.branch_id = ?'; params.push(Number(branch)); }
  sql += ' ORDER BY e.id DESC';
  return c.json(all(sql, ...params));
});

employees.get('/employees/:id', (c) => {
  const cid = c.get('companyId');
  const id = Number(c.req.param('id'));
  const emp = get(`
    SELECT e.*, d.name AS department_name, g.name AS designation_name,
           b.name AS branch_name, s.name AS shift_name
    FROM employees e
    LEFT JOIN departments d ON d.id = e.department_id
    LEFT JOIN designations g ON g.id = e.designation_id
    LEFT JOIN branches b ON b.id = e.branch_id
    LEFT JOIN shifts s ON s.id = e.shift_id
    WHERE e.id = ? AND e.company_id = ?`, id, cid);
  if (!emp) return c.json({ error: 'Employee not found' }, 404);
  const custom = all(`
    SELECT cf.id AS field_id, cf.label, cf.type, cf.required, cf.options_json, cv.value
    FROM employee_custom_values cv JOIN employee_custom_fields cf ON cf.id = cv.field_id
    WHERE cv.employee_id = ? AND cv.company_id = ?`, id, cid);
  const documents = all('SELECT * FROM employee_documents WHERE employee_id = ? AND company_id = ? ORDER BY id DESC', id, cid);
  const onboarding = all('SELECT * FROM onboarding_tasks WHERE employee_id = ? AND company_id = ? ORDER BY due_date', id, cid);
  const history = all(`
    SELECT 'attendance' AS kind, date, status, note, created_at FROM attendance WHERE employee_id = ? AND company_id = ?
    UNION ALL
    SELECT 'leave' AS kind, from_date AS date, status, reason AS note, created_at FROM leave_requests WHERE employee_id = ? AND company_id = ?
    ORDER BY date DESC LIMIT 30`, id, cid, id, cid);
  return c.json({ ...emp, custom, documents, onboarding, history });
});

employees.post('/employees', async (c) => {
  const cid = c.get('companyId');
  const b = await c.req.json().catch(() => ({}));
  if (!b.name) return c.json({ error: 'Name is required' }, 400);
  const count = get('SELECT COUNT(*) AS n FROM employees WHERE company_id = ?', cid).n;
  const code = b.code && String(b.code).trim() ? String(b.code).trim() : `EMP-${String(count + 1).padStart(4, '0')}`;
  if (get('SELECT id FROM employees WHERE company_id = ? AND code = ?', cid, code)) {
    return c.json({ error: 'Employee code already exists' }, 409);
  }
  const joining = b.joining_date || dhakaDate();
  const result = tx(() => {
    const r = run(`
      INSERT INTO employees (company_id, code, name, email, phone, address, emergency_contact,
        department_id, designation_id, branch_id, shift_id, joining_date, date_of_birth, employment_type, status,
        basic_salary_minor, house_rent_minor, medical_minor, transport_minor, other_allowance_minor,
        bank_account, bkash_number, photo_url, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      cid, code, b.name, b.email || null, b.phone || null, b.address || null, b.emergency_contact || null,
      b.department_id || null, b.designation_id || null, b.branch_id || null, b.shift_id || null,
      joining, b.date_of_birth || null, b.employment_type || 'full_time', b.status || 'Active',
      toMinor(b.basic_salary), toMinor(b.house_rent), toMinor(b.medical), toMinor(b.transport), toMinor(b.other_allowance),
      b.bank_account || null, b.bkash_number || null, b.photo_url || null, nowIso()
    );
    const empId = r.id;
    let userId = null;
    // optional employee login
    if (b.create_login && b.email && b.login_password) {
      const email = String(b.email).toLowerCase();
      if (get('SELECT id FROM users WHERE email = ?', email)) throw new Error('Email already used by another login');
      const u = run(
        "INSERT INTO users (company_id, name, email, password_hash, role, status, employee_id, created_at) VALUES (?,?,?,?,?,?,?,?)",
        cid, b.name, email, hashPassword(String(b.login_password)), 'employee', 'active', empId, nowIso()
      );
      userId = u.id;
      run('UPDATE employees SET user_id = ? WHERE id = ?', userId, empId);
    }
    // custom field values
    const custom = b.custom || {};
    for (const [fid, value] of Object.entries(custom)) {
      if (value === undefined || value === null || value === '') continue;
      run('INSERT INTO employee_custom_values (company_id, employee_id, field_id, value) VALUES (?,?,?,?)', cid, empId, Number(fid), String(value));
    }
    createOnboarding(cid, empId, joining, c.get('user').sub);
    audit(cid, c.get('user').sub, 'employee.create', 'employee', empId, { name: b.name, code });
    return empId;
  });
  return c.json(get('SELECT * FROM employees WHERE id = ?', result));
});

employees.patch('/employees/:id', async (c) => {
  const cid = c.get('companyId');
  const id = Number(c.req.param('id'));
  const existing = get('SELECT * FROM employees WHERE id = ? AND company_id = ?', id, cid);
  if (!existing) return c.json({ error: 'Employee not found' }, 404);
  const b = await c.req.json().catch(() => ({}));
  const map = {
    name: 'name', email: 'email', phone: 'phone', address: 'address', emergency_contact: 'emergency_contact',
    department_id: 'department_id', designation_id: 'designation_id', branch_id: 'branch_id', shift_id: 'shift_id',
    joining_date: 'joining_date', date_of_birth: 'date_of_birth', employment_type: 'employment_type', status: 'status',
    bank_account: 'bank_account', bkash_number: 'bkash_number', photo_url: 'photo_url', code: 'code',
  };
  const sets = [];
  const vals = [];
  for (const [k, col] of Object.entries(map)) {
    if (b[k] !== undefined) { sets.push(`${col} = ?`); vals.push(b[k] === '' ? null : b[k]); }
  }
  const moneyMap = {
    basic_salary: 'basic_salary_minor', house_rent: 'house_rent_minor', medical: 'medical_minor',
    transport: 'transport_minor', other_allowance: 'other_allowance_minor',
  };
  for (const [k, col] of Object.entries(moneyMap)) {
    if (b[k] !== undefined) { sets.push(`${col} = ?`); vals.push(toMinor(b[k])); }
  }
  if (sets.length) run(`UPDATE employees SET ${sets.join(', ')} WHERE id = ? AND company_id = ?`, ...vals, id, cid);
  if (b.custom && typeof b.custom === 'object') {
    for (const [fid, value] of Object.entries(b.custom)) {
      run(`INSERT INTO employee_custom_values (company_id, employee_id, field_id, value) VALUES (?,?,?,?)
           ON CONFLICT(employee_id, field_id) DO UPDATE SET value = excluded.value`,
        cid, id, Number(fid), value == null ? null : String(value));
    }
  }
  audit(cid, c.get('user').sub, 'employee.update', 'employee', id, b);
  return c.json(get('SELECT * FROM employees WHERE id = ?', id));
});

// Resign / leave: create exit steps and mark resigned
employees.post('/employees/:id/resign', async (c) => {
  const cid = c.get('companyId');
  const id = Number(c.req.param('id'));
  const emp = get('SELECT * FROM employees WHERE id = ? AND company_id = ?', id, cid);
  if (!emp) return c.json({ error: 'Employee not found' }, 404);
  const b = await c.req.json().catch(() => ({}));
  const today = dhakaDate();
  tx(() => {
    run("UPDATE employees SET status = 'Resigned', exit_note = ? WHERE id = ?", b.note || null, id);
    for (const [title, owner] of [['Asset return', 'IT'], ['Account closure', 'IT'], ['Exit interview', 'HR'], ['Final settlement approval', 'Accounts']]) {
      run('INSERT INTO onboarding_tasks (company_id, employee_id, title, owner, due_date, done, created_at) VALUES (?,?,?,?,?,0,?)',
        cid, id, title, owner, today, nowIso());
    }
    audit(cid, c.get('user').sub, 'employee.resign', 'employee', id, b);
  });
  return c.json(get('SELECT * FROM employees WHERE id = ?', id));
});

// Final settlement draft (pending admin approval; never automatic payment)
employees.get('/employees/:id/final-settlement', (c) => {
  const cid = c.get('companyId');
  const id = Number(c.req.param('id'));
  const emp = get('SELECT * FROM employees WHERE id = ? AND company_id = ?', id, cid);
  if (!emp) return c.json({ error: 'Employee not found' }, 404);
  const payroll = getSetting(cid, 'payroll', {});
  const loan = get("SELECT COALESCE(SUM(remaining_minor),0) AS rem FROM employee_loans WHERE employee_id = ? AND company_id = ? AND status = 'Approved'", id, cid);
  const pendingSalary = emp.basic_salary_minor + emp.house_rent_minor + emp.medical_minor + emp.transport_minor + emp.other_allowance_minor;
  const pfEmployee = Math.round(emp.basic_salary_minor * Number(payroll.pfEmployeeRate || 0) / 100);
  const pfCompany = Math.round(emp.basic_salary_minor * Number(payroll.pfCompanyRate || 0) / 100);
  // service months
  let months = 0;
  if (emp.joining_date) {
    const j = new Date(emp.joining_date);
    const n = new Date();
    months = Math.max(0, (n.getFullYear() - j.getFullYear()) * 12 + (n.getMonth() - j.getMonth()));
  }
  const gratuity = payroll.gratuityMonths > 0 ? Math.round(emp.basic_salary_minor * Number(payroll.gratuityMonths) * (months / 12)) : 0;
  return c.json({
    employee_id: id,
    pending_salary_minor: pendingSalary,
    pf_employee_minor: pfEmployee,
    pf_company_minor: pfCompany,
    gratuity_minor: gratuity,
    loan_outstanding_minor: Number(loan.rem || 0),
    net_minor: pendingSalary + pfEmployee + pfCompany + gratuity - Number(loan.rem || 0),
    service_months: months,
    status: 'Draft (needs admin approval)',
    note: 'Gratuity and PF use rates from Settings. Not final until an admin approves.',
  });
});

// Documents
employees.get('/employees/:id/documents', (c) => {
  const cid = c.get('companyId');
  const id = Number(c.req.param('id'));
  return c.json(all('SELECT * FROM employee_documents WHERE employee_id = ? AND company_id = ? ORDER BY id DESC', id, cid));
});

employees.post('/employees/:id/documents', async (c) => {
  const cid = c.get('companyId');
  const id = Number(c.req.param('id'));
  const b = await c.req.json().catch(() => ({}));
  if (!b.title) return c.json({ error: 'Document title is required' }, 400);
  const r = run(
    'INSERT INTO employee_documents (company_id, employee_id, title, file_name, file_url, uploaded_by, uploaded_at) VALUES (?,?,?,?,?,?,?)',
    cid, id, b.title, b.file_name || null, b.file_url || null, c.get('user').sub, nowIso()
  );
  audit(cid, c.get('user').sub, 'employee.document.add', 'employee', id, { title: b.title });
  return c.json(get('SELECT * FROM employee_documents WHERE id = ?', r.id));
});

// Onboarding tasks
employees.post('/employees/:id/onboarding', async (c) => {
  const cid = c.get('companyId');
  const id = Number(c.req.param('id'));
  const b = await c.req.json().catch(() => ({}));
  if (!b.title) return c.json({ error: 'Task title is required' }, 400);
  const r = run('INSERT INTO onboarding_tasks (company_id, employee_id, title, owner, due_date, done, created_at) VALUES (?,?,?,?,?,0,?)',
    cid, id, b.title, b.owner || null, b.due_date || dhakaDate(), nowIso());
  return c.json(get('SELECT * FROM onboarding_tasks WHERE id = ?', r.id));
});

employees.patch('/onboarding-tasks/:id', async (c) => {
  const cid = c.get('companyId');
  const id = Number(c.req.param('id'));
  const b = await c.req.json().catch(() => ({}));
  const done = b.done ? 1 : 0;
  run('UPDATE onboarding_tasks SET done = ?, done_by = CASE WHEN ?=1 THEN ? ELSE NULL END, done_at = CASE WHEN ?=1 THEN ? ELSE NULL END WHERE id = ? AND company_id = ?',
    done, done, c.get('user').sub, done, nowIso(), id, cid);
  return c.json(get('SELECT * FROM onboarding_tasks WHERE id = ? AND company_id = ?', id, cid));
});

// Custom fields
employees.get('/custom-fields', (c) => {
  const cid = c.get('companyId');
  return c.json(all('SELECT * FROM employee_custom_fields WHERE company_id = ? ORDER BY id', cid));
});

employees.post('/custom-fields', async (c) => {
  const cid = c.get('companyId');
  const b = await c.req.json().catch(() => ({}));
  if (!b.label) return c.json({ error: 'Label is required' }, 400);
  const key = (b.field_key || b.label).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'field';
  const r = run(
    'INSERT INTO employee_custom_fields (company_id, field_key, label, type, required, options_json, created_at) VALUES (?,?,?,?,?,?,?)',
    cid, key, b.label, b.type || 'text', b.required ? 1 : 0, JSON.stringify(b.options || []), nowIso()
  );
  audit(cid, c.get('user').sub, 'customField.create', 'custom_field', r.id, b);
  return c.json(get('SELECT * FROM employee_custom_fields WHERE id = ?', r.id));
});

employees.delete('/custom-fields/:id', (c) => {
  const cid = c.get('companyId');
  const id = Number(c.req.param('id'));
  run('DELETE FROM employee_custom_values WHERE field_id = ? AND company_id = ?', id, cid);
  run('DELETE FROM employee_custom_fields WHERE id = ? AND company_id = ?', id, cid);
  return c.json({ ok: true });
});

// Employee self profile
employees.get('/me/profile', (c) => {
  const emp = employeeForUser(c.get('user'));
  if (!emp) return c.json({ error: 'No employee record linked to this user' }, 404);
  return c.json(emp);
});

export default employees;

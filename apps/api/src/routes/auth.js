import { Hono } from 'hono';
import { createHash, randomInt } from 'node:crypto';
import { all, get, run, tx } from '../db.js';
import { nowIso, audit, setSetting, dhakaDate } from '../util.js';
import { hashPassword, checkPassword, issueToken, requireAuth, requireRole } from '../auth.js';
import { queueMessage } from '../notify.js';

const hashCode = (code) => createHash('sha256').update(String(code)).digest('hex');

const auth = new Hono();

const DEFAULT_LEAVE_TYPES = [
  ['Annual Leave', 15, 1],
  ['Casual Leave', 10, 1],
  ['Sick Leave', 14, 1],
  ['Maternity Leave', 112, 1],
  ['Unpaid Leave', 0, 0],
];

export function provisionCompany(name, email, phone) {
  return tx(() => {
    const now = nowIso();
    const plan = get("SELECT id FROM plans ORDER BY price_minor ASC LIMIT 1");
    const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'company';
    let slug = slugBase;
    let n = 1;
    while (get('SELECT id FROM companies WHERE slug = ?', slug)) slug = `${slugBase}-${++n}`;
    const c = run(
      'INSERT INTO companies (name, slug, plan_id, status, created_at) VALUES (?,?,?,?,?)',
      name, slug, plan?.id ?? null, 'active', now
    );
    const cid = c.id;
    run('INSERT INTO branches (company_id, name, address) VALUES (?,?,?)', cid, 'Head Office', 'Dhaka');
    for (const d of ['Human Resources', 'Accounts', 'Operations', 'Sales', 'IT']) {
      run('INSERT INTO departments (company_id, name) VALUES (?,?)', cid, d);
    }
    for (const d of ['Manager', 'Officer', 'Executive', 'Engineer', 'Accountant']) {
      run('INSERT INTO designations (company_id, name) VALUES (?,?)', cid, d);
    }
    run(
      'INSERT INTO shifts (company_id, name, start_time, end_time, grace_minutes, weekly_off_days) VALUES (?,?,?,?,?,?)',
      cid, 'General Shift', '09:00', '18:00', 10, '5'
    );
    for (const [nm, quota, paid] of DEFAULT_LEAVE_TYPES) {
      run('INSERT INTO leave_types (company_id, name, annual_quota, paid) VALUES (?,?,?,?)', cid, nm, quota, paid);
    }
    run("INSERT INTO holidays (company_id, date, name) VALUES (?,?,?)", cid, dhakaDate().slice(0, 4) + '-03-26', 'Independence Day');
    run("INSERT INTO holidays (company_id, date, name) VALUES (?,?,?)", cid, dhakaDate().slice(0, 4) + '-12-16', 'Victory Day');
    setSetting(cid, 'companyProfile', { name, email, phone: phone || '', address: 'Dhaka, Bangladesh' });
    setSetting(cid, 'payroll', {
      taxSlabs: [], pfEmployeeRate: 0, pfCompanyRate: 0, gratuityMonths: 0,
      overtimeRateMinor: 0, lateDeductionMinor: 0, absentDeductionMode: 'daily',
    });
    setSetting(cid, 'bonusBudget', { allocatedMinor: 0 });
    setSetting(cid, 'weeklyOffDays', [5]);
    return cid;
  });
}

auth.post('/auth/register', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const companyName = String(b.companyName || '').trim();
  const name = String(b.name || '').trim();
  const email = String(b.email || '').trim().toLowerCase();
  const password = String(b.password || '');
  if (!companyName || !name || !email || password.length < 6) {
    return c.json({ error: 'Company name, name, email and a password of at least 6 characters are required' }, 400);
  }
  if (get('SELECT id FROM users WHERE email = ?', email)) {
    return c.json({ error: 'This email is already registered' }, 409);
  }
  const cid = provisionCompany(companyName, email, b.phone);
  const u = run(
    "INSERT INTO users (company_id, name, email, password_hash, role, status, created_at) VALUES (?,?,?,?,?,?,?)",
    cid, name, email, hashPassword(password), 'company_admin', 'active', nowIso()
  );
  audit(cid, u.id, 'company.register', 'company', cid, { companyName });
  const user = get('SELECT id, company_id, name, email, role FROM users WHERE id = ?', u.id);
  const token = await issueToken(user);
  return c.json({ token, user });
});

auth.post('/auth/login', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const email = String(b.email || '').trim().toLowerCase();
  const password = String(b.password || '');
  const user = get('SELECT * FROM users WHERE email = ?', email);
  if (!user || !checkPassword(password, user.password_hash)) {
    return c.json({ error: 'Invalid email or password' }, 401);
  }
  if (user.status !== 'active') return c.json({ error: 'Account is not active' }, 403);
  run('INSERT INTO login_history (company_id, user_id, email, at) VALUES (?,?,?,?)', user.company_id, user.id, email, nowIso());
  const token = await issueToken(user);
  return c.json({
    token,
    user: { id: user.id, company_id: user.company_id, name: user.name, email: user.email, role: user.role },
  });
});

// ---- Password reset (6-digit code, valid 15 minutes) ----
// No email/SMS provider is connected yet, so the code is written to the outbox
// and returned as devCode for local use. Once a provider is set, send it by email.
auth.post('/auth/forgot', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const email = String(b.email || '').trim().toLowerCase();
  if (!email) return c.json({ error: 'Email is required' }, 400);
  const user = get('SELECT id, company_id, name, email FROM users WHERE email = ?', email);
  if (!user) return c.json({ ok: true, message: 'If this email exists, a reset code was sent.' });
  const code = String(randomInt(0, 1000000)).padStart(6, '0');
  const expires = new Date(Date.now() + 15 * 60000).toISOString();
  run('INSERT INTO password_resets (user_id, email, code, expires_at, created_at) VALUES (?,?,?,?,?)', user.id, email, hashCode(code), expires, nowIso());
  queueMessage(user.company_id, 'email', email, 'Shunno HRM password reset', `Your password reset code is ${code}. It expires in 15 minutes.`);
  return c.json({ ok: true, devCode: code, message: 'Email service is not connected yet. Use the code shown here.' });
});

auth.post('/auth/reset', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const email = String(b.email || '').trim().toLowerCase();
  const code = String(b.code || '').trim();
  const password = String(b.password || '');
  if (!email || !code || password.length < 6) return c.json({ error: 'Email, code and a password of at least 6 characters are required' }, 400);
  const user = get('SELECT id, company_id, email FROM users WHERE email = ?', email);
  if (!user) return c.json({ error: 'Invalid email or code' }, 400);
  const row = get(`SELECT * FROM password_resets WHERE user_id = ? AND email = ? AND code = ? AND used_at IS NULL
     AND expires_at > ? ORDER BY id DESC LIMIT 1`, user.id, email, hashCode(code), nowIso());
  if (!row) return c.json({ error: 'Invalid or expired code' }, 400);
  run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(password), user.id);
  run('UPDATE password_resets SET used_at = ? WHERE id = ?', nowIso(), row.id);
  audit(user.company_id, user.id, 'auth.passwordReset', 'user', user.id, null);
  return c.json({ ok: true });
});

auth.get('/auth/me', requireAuth, (c) => {
  const u = c.get('user');
  const user = get('SELECT id, company_id, name, email, role, employee_id FROM users WHERE id = ?', u.sub);
  const company = u.companyId
    ? get('SELECT c.id, c.name, c.slug, c.status, c.logo_url, p.name_en AS plan_name, p.code AS plan_code FROM companies c LEFT JOIN plans p ON p.id = c.plan_id WHERE c.id = ?', u.companyId)
    : null;
  const employee = u.companyId
    ? get('SELECT id, name, code, designation_id, department_id, branch_id FROM employees WHERE company_id = ? AND user_id = ?', u.companyId, u.sub)
    : null;
  return c.json({ user, company, employee });
});

// ---- Superadmin platform routes ----
const platform = new Hono();
platform.use('*', requireAuth, requireRole('superadmin'));

platform.get('/stats', (c) => {
  return c.json({
    companies: get('SELECT COUNT(*) AS n FROM companies').n,
    activeCompanies: get("SELECT COUNT(*) AS n FROM companies WHERE status='active'").n,
    users: get('SELECT COUNT(*) AS n FROM users').n,
    employees: get('SELECT COUNT(*) AS n FROM employees').n,
    plans: get('SELECT COUNT(*) AS n FROM plans').n,
  });
});

platform.get('/companies', (c) => {
  const rows = all(`
    SELECT c.id, c.name, c.slug, c.status, c.created_at,
           p.name_en AS plan_name, p.code AS plan_code, p.price_minor,
           (SELECT COUNT(*) FROM users u WHERE u.company_id = c.id) AS users,
           (SELECT COUNT(*) FROM employees e WHERE e.company_id = c.id) AS employees
    FROM companies c LEFT JOIN plans p ON p.id = c.plan_id
    ORDER BY c.id DESC`);
  return c.json(rows);
});

platform.patch('/companies/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const b = await c.req.json().catch(() => ({}));
  if (b.status) run('UPDATE companies SET status = ? WHERE id = ?', b.status, id);
  if (b.planId) run('UPDATE companies SET plan_id = ? WHERE id = ?', b.planId, id);
  audit(null, c.get('user').sub, 'platform.company.update', 'company', id, b);
  return c.json(get('SELECT * FROM companies WHERE id = ?', id));
});

platform.get('/plans', (c) => c.json(all('SELECT * FROM plans ORDER BY price_minor ASC')));

platform.post('/plans', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  if (!b.code || !b.name_en) return c.json({ error: 'Code and name are required' }, 400);
  const r = run(
    'INSERT INTO plans (code, name_en, name_bn, price_minor, max_employees, features_json) VALUES (?,?,?,?,?,?)',
    b.code, b.name_en, b.name_bn || b.name_en, Number(b.price_minor || 0), Number(b.max_employees || 50),
    JSON.stringify(b.features || [])
  );
  return c.json(get('SELECT * FROM plans WHERE id = ?', r.id));
});

export default auth;
export { platform };

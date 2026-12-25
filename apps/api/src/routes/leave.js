import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { nowIso, audit, dhakaDate, dhakaMonth, workingDays, getSetting } from '../util.js';
import { employeeForUser, canApprove } from '../auth.js';

const leave = new Hono();

function yearOf(d) { return Number((d || dhakaDate()).slice(0, 4)); }

function ensureBalance(cid, employeeId, leaveTypeId, year) {
  let row = get('SELECT * FROM leave_balances WHERE company_id = ? AND employee_id = ? AND leave_type_id = ? AND year = ?',
    cid, employeeId, leaveTypeId, year);
  if (!row) {
    const lt = get('SELECT * FROM leave_types WHERE id = ? AND company_id = ?', leaveTypeId, cid);
    const allocated = Number(lt?.annual_quota || 0);
    const r = run('INSERT INTO leave_balances (company_id, employee_id, leave_type_id, year, allocated, used) VALUES (?,?,?,?,?,0)',
      cid, employeeId, leaveTypeId, year, allocated);
    row = get('SELECT * FROM leave_balances WHERE id = ?', r.id);
  }
  return row;
}

leave.get('/leave/types', (c) => {
  const cid = c.get('companyId');
  return c.json(all('SELECT * FROM leave_types WHERE company_id = ? ORDER BY id', cid));
});

leave.get('/leave/balances', (c) => {
  const cid = c.get('companyId');
  const emp = employeeForUser(c.get('user'));
  const employeeId = c.req.query('employeeId') ? Number(c.req.query('employeeId')) : emp?.id;
  const year = Number(c.req.query('year') || yearOf());
  if (!employeeId) {
    // admin view: return all balances for the year
    return c.json(all(`SELECT lb.*, e.name AS employee_name, lt.name AS leave_type_name
      FROM leave_balances lb JOIN employees e ON e.id = lb.employee_id JOIN leave_types lt ON lt.id = lb.leave_type_id
      WHERE lb.company_id = ? AND lb.year = ?`, cid, year));
  }
  const types = all('SELECT * FROM leave_types WHERE company_id = ? ORDER BY id', cid);
  const out = types.map((t) => {
    const row = ensureBalance(cid, employeeId, t.id, year);
    return { leave_type_id: t.id, leave_type_name: t.name, paid: t.paid, year, allocated: row.allocated, used: row.used, remaining: row.allocated - row.used };
  });
  return c.json(out);
});

leave.post('/leave/apply', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const empMe = employeeForUser(user);
  const b = await c.req.json().catch(() => ({}));
  const employeeId = empMe ? empMe.id : Number(b.employee_id);
  if (!employeeId || !b.leave_type_id || !b.from_date || !b.to_date) {
    return c.json({ error: 'Leave type, from date and to date are required' }, 400);
  }
  if (b.to_date < b.from_date) return c.json({ error: 'To date cannot be before from date' }, 400);
  const lt = get('SELECT * FROM leave_types WHERE id = ? AND company_id = ?', Number(b.leave_type_id), cid);
  if (!lt) return c.json({ error: 'Leave type not found' }, 404);
  const weeklyOff = getSetting(cid, 'weeklyOffDays', [5]);
  let days = workingDays(cid, b.from_date, b.to_date, weeklyOff);
  if (days <= 0) days = 1;
  const year = yearOf(b.from_date);
  if (lt.paid && Number(lt.annual_quota) > 0) {
    const bal = ensureBalance(cid, employeeId, lt.id, year);
    if (bal.allocated - bal.used < days) {
      return c.json({ error: `Not enough ${lt.name} balance. Remaining: ${bal.allocated - bal.used} day(s)` }, 400);
    }
  }
  const r = run(`INSERT INTO leave_requests (company_id, employee_id, leave_type_id, from_date, to_date, days, reason, status, created_at)
    VALUES (?,?,?,?,?,?,?,?,?)`, cid, employeeId, lt.id, b.from_date, b.to_date, days, b.reason || null, 'Pending', nowIso());
  audit(cid, user.sub, 'leave.apply', 'leave_request', r.id, { days, type: lt.name });
  return c.json(get('SELECT * FROM leave_requests WHERE id = ?', r.id));
});

leave.get('/leave/requests', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const emp = employeeForUser(user);
  const admin = canApprove(user.role);
  const mineOnly = c.req.query('mine') === '1' || !admin;
  let sql = `SELECT lr.*, e.name AS employee_name, e.code AS employee_code, lt.name AS leave_type_name
    FROM leave_requests lr JOIN employees e ON e.id = lr.employee_id JOIN leave_types lt ON lt.id = lr.leave_type_id
    WHERE lr.company_id = ?`;
  const params = [cid];
  if (mineOnly) { sql += ' AND lr.employee_id = ?'; params.push(emp?.id || 0); }
  if (c.req.query('status')) { sql += ' AND lr.status = ?'; params.push(c.req.query('status')); }
  sql += ' ORDER BY lr.id DESC LIMIT 300';
  return c.json(all(sql, ...params));
});

export default leave;

import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { nowIso, audit, dhakaDate, dhakaMonth, workingDays, getSetting } from '../util.js';
import { employeeForUser, canApprove } from '../auth.js';
import { refreshDraftPayrollForEmployee } from './payroll.js';
import { notifyRole } from '../notify.js';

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

// Apply all effects of an approved leave: balance, attendance rows and Draft payroll.
export function applyApprovedLeave(cid, r, actor) {
  const year = Number(r.from_date.slice(0, 4));
  const lt = get('SELECT * FROM leave_types WHERE id = ?', r.leave_type_id);
  const paid = r.pay_type ? r.pay_type === 'paid' : !!lt?.paid;
  if (paid && lt && Number(lt.annual_quota) > 0) {
    const bal = ensureBalance(cid, r.employee_id, r.leave_type_id, year);
    run('UPDATE leave_balances SET used = used + ? WHERE id = ?', r.days, bal.id);
  }
  // Write leave days into attendance so they are not counted absent
  const weeklyOff = getSetting(cid, 'weeklyOffDays', [5]);
  const off = new Set(weeklyOff.map(Number));
  const holidays = new Set(all('SELECT date FROM holidays WHERE company_id = ?', cid).map((h) => h.date));
  const now = nowIso();
  const start = new Date(r.from_date + 'T00:00:00Z');
  const end = new Date(r.to_date + 'T00:00:00Z');
  for (let d = start; d <= end; d = new Date(d.getTime() + 86400000)) {
    const iso = d.toISOString().slice(0, 10);
    if (off.has(d.getUTCDay()) || holidays.has(iso)) continue;
    run(`INSERT INTO attendance (company_id, employee_id, date, status, method, note, created_at)
         VALUES (?,?,?,?,?,?,?)
         ON CONFLICT(employee_id, date) DO UPDATE SET status = 'Leave', method = 'leave', note = excluded.note`,
      cid, r.employee_id, iso, 'Leave', 'leave', `${lt?.name || 'Leave'} (${paid ? 'paid' : 'unpaid'})`, now);
  }
  // Recalculate Draft payroll for every month this leave touches, so it is never deducted.
  let m = r.from_date.slice(0, 7);
  const endM = r.to_date.slice(0, 7);
  while (m <= endM) {
    refreshDraftPayrollForEmployee(cid, r.employee_id, m);
    const [y, mo] = m.split('-').map(Number);
    m = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
  }
}

leave.get('/leave/types', (c) => {
  const cid = c.get('companyId');
  return c.json(all('SELECT * FROM leave_types WHERE company_id = ? AND deleted_at IS NULL ORDER BY id', cid));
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
  const types = all('SELECT * FROM leave_types WHERE company_id = ? AND deleted_at IS NULL ORDER BY id', cid);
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
  const target = get('SELECT * FROM employees WHERE id = ? AND company_id = ? AND deleted_at IS NULL', employeeId, cid);
  if (!target) return c.json({ error: 'Employee not found' }, 404);
  const payType = b.pay_type === 'unpaid' ? 'unpaid' : b.pay_type === 'paid' ? 'paid' : (lt.paid ? 'paid' : 'unpaid');
  // Only permanent employees can apply for unpaid leave. Management can give
  // paid or unpaid leave to anyone through the manual leave form.
  if (payType === 'unpaid' && !target.permanent) {
    return c.json({ error: 'Only permanent employees can apply for unpaid leave. Management can give unpaid leave manually.' }, 403);
  }
  const weeklyOff = getSetting(cid, 'weeklyOffDays', [5]);
  let days = workingDays(cid, b.from_date, b.to_date, weeklyOff);
  if (days <= 0) days = 1;
  const year = yearOf(b.from_date);
  if (payType === 'paid' && Number(lt.annual_quota) > 0) {
    const bal = ensureBalance(cid, employeeId, lt.id, year);
    if (bal.allocated - bal.used < days) {
      return c.json({ error: `Not enough ${lt.name} balance. Remaining: ${bal.allocated - bal.used} day(s)` }, 400);
    }
  }
  const r = run(`INSERT INTO leave_requests (company_id, employee_id, leave_type_id, from_date, to_date, days, pay_type, reason, status, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`, cid, employeeId, lt.id, b.from_date, b.to_date, days, payType, b.reason || null, 'Pending', nowIso());
  audit(cid, user.sub, 'leave.apply', 'leave_request', r.id, { days, type: lt.name, payType });
  notifyRole(cid, ['ceo', 'company_admin', 'hr_manager'], {
    type: 'leave', title: 'New leave request',
    body: `${target.name} · ${lt.name} (${days} day(s), ${payType})`,
    link: '/app/approvals',
  }, user.sub);
  return c.json(get('SELECT * FROM leave_requests WHERE id = ?', r.id));
});

// Admin/HR can record leave directly (saved as Approved).
leave.post('/leave/manual', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json().catch(() => ({}));
  const employeeId = Number(b.employee_id);
  const typeId = Number(b.leave_type_id);
  if (!employeeId || !typeId || !b.from_date || !b.to_date) {
    return c.json({ error: 'Employee, leave type, from date and to date are required' }, 400);
  }
  if (b.to_date < b.from_date) return c.json({ error: 'To date cannot be before from date' }, 400);
  if (!b.reason || !String(b.reason).trim()) return c.json({ error: 'Reason is required' }, 400);
  if (!get('SELECT id FROM employees WHERE id = ? AND company_id = ? AND deleted_at IS NULL', employeeId, cid)) {
    return c.json({ error: 'Employee not found' }, 404);
  }
  const lt = get('SELECT * FROM leave_types WHERE id = ? AND company_id = ? AND deleted_at IS NULL', typeId, cid);
  if (!lt) return c.json({ error: 'Leave type not found' }, 404);
  // Management can give paid or unpaid leave to any employee (including probation,
  // notice period and interns).
  const payType = b.pay_type === 'unpaid' ? 'unpaid' : b.pay_type === 'paid' ? 'paid' : (lt.paid ? 'paid' : 'unpaid');
  const weeklyOff = getSetting(cid, 'weeklyOffDays', [5]);
  let days = workingDays(cid, b.from_date, b.to_date, weeklyOff);
  if (days <= 0) days = 1;
  const now = nowIso();
  const actor = user.sub;
  const newId = tx(() => {
    const res = run(`INSERT INTO leave_requests (company_id, employee_id, leave_type_id, from_date, to_date, days, pay_type, reason, status, decided_by, decided_at, decision_note, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      cid, employeeId, typeId, b.from_date, b.to_date, days, payType, String(b.reason).trim(), 'Approved', actor, now, `Manual entry by admin (${payType})`, now);
    applyApprovedLeave(cid, get('SELECT * FROM leave_requests WHERE id = ?', res.id), actor);
    audit(cid, actor, 'leave.manual', 'leave_request', res.id, { employee_id: employeeId, days, payType });
    return res.id;
  });
  return c.json(get('SELECT * FROM leave_requests WHERE id = ?', newId));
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

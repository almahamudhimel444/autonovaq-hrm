import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { nowIso, audit, dhakaDate, dhakaMonth } from '../util.js';
import { employeeForUser, canApprove } from '../auth.js';

const attendance = new Hono();

function lateMinutesFor(cid, employeeId, checkInIso) {
  const emp = get('SELECT shift_id FROM employees WHERE id = ? AND company_id = ?', employeeId, cid);
  const shift = emp?.shift_id ? get('SELECT * FROM shifts WHERE id = ?', emp.shift_id) : null;
  if (!shift || !checkInIso) return 0;
  const [h, m] = shift.start_time.split(':').map(Number);
  const d = new Date(checkInIso);
  // Compare in Asia/Dhaka local time
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit', hour12: false }).format(d).split(':').map(Number);
  const late = parts[0] * 60 + parts[1] - (h * 60 + m) - Number(shift.grace_minutes || 0);
  return Math.max(0, late);
}

function earlyMinutesFor(cid, employeeId, checkOutIso) {
  const emp = get('SELECT shift_id FROM employees WHERE id = ? AND company_id = ?', employeeId, cid);
  const shift = emp?.shift_id ? get('SELECT * FROM shifts WHERE id = ?', emp.shift_id) : null;
  if (!shift || !checkOutIso) return 0;
  const [h, m] = shift.end_time.split(':').map(Number);
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit', hour12: false })
    .format(new Date(checkOutIso)).split(':').map(Number);
  return Math.max(0, (h * 60 + m) - (parts[0] * 60 + parts[1]));
}

attendance.get('/attendance', (c) => {
  const cid = c.get('companyId');
  const date = c.req.query('date');
  const month = c.req.query('month');
  const employeeId = c.req.query('employeeId');
  let sql = `
    SELECT a.*, e.name AS employee_name, e.code AS employee_code, b.name AS branch_name
    FROM attendance a JOIN employees e ON e.id = a.employee_id
    LEFT JOIN branches b ON b.id = e.branch_id
    WHERE a.company_id = ?`;
  const params = [cid];
  if (date) { sql += ' AND a.date = ?'; params.push(date); }
  if (month) { sql += ' AND a.date LIKE ?'; params.push(`${month}%`); }
  if (employeeId) { sql += ' AND a.employee_id = ?'; params.push(Number(employeeId)); }
  sql += ' ORDER BY a.date DESC, e.name LIMIT 500';
  return c.json(all(sql, ...params));
});

// Today's attendance for the logged-in employee
attendance.get('/attendance/today', (c) => {
  const cid = c.get('companyId');
  const emp = employeeForUser(c.get('user'));
  if (!emp) return c.json({ error: 'No employee record' }, 404);
  const today = dhakaDate();
  const row = get('SELECT * FROM attendance WHERE company_id = ? AND employee_id = ? AND date = ?', cid, emp.id, today);
  const shift = emp.shift_id ? get('SELECT * FROM shifts WHERE id = ?', emp.shift_id) : null;
  return c.json({ date: today, attendance: row || null, shift });
});

attendance.get('/attendance/mine', (c) => {
  const cid = c.get('companyId');
  const emp = employeeForUser(c.get('user'));
  if (!emp) return c.json({ error: 'No employee record' }, 404);
  const month = c.req.query('month') || dhakaMonth();
  return c.json(all('SELECT * FROM attendance WHERE company_id = ? AND employee_id = ? AND date LIKE ? ORDER BY date DESC',
    cid, emp.id, `${month}%`));
});

attendance.post('/attendance/check-in', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const emp = employeeForUser(user);
  if (!emp) return c.json({ error: 'No employee record linked to this login' }, 404);
  const b = await c.req.json().catch(() => ({}));
  const today = dhakaDate();
  const existing = get('SELECT * FROM attendance WHERE company_id = ? AND employee_id = ? AND date = ?', cid, emp.id, today);
  if (existing && existing.check_in) return c.json({ error: 'Already checked in today' }, 409);
  const now = nowIso();
  const late = lateMinutesFor(cid, emp.id, now);
  let flagged = 0;
  let note = b.note || null;
  // Geofence check (flag only when outside branch radius)
  if (emp.branch_id && b.lat != null && b.lng != null) {
    const br = get('SELECT lat, lng, geofence_radius_m FROM branches WHERE id = ?', emp.branch_id);
    if (br && br.lat != null && br.lng != null) {
      const dist = haversine(b.lat, b.lng, br.lat, br.lng);
      if (dist > Number(br.geofence_radius_m || 200)) {
        flagged = 1;
        note = ((note ? note + ' | ' : '') + `Outside geofence (${Math.round(dist)}m)` + (b.in_office_confirmed ? ' | Employee confirmed in office' : ''));
      }
    }
  }
  run(`INSERT INTO attendance (company_id, employee_id, date, check_in, status, method, lat, lng, selfie_url, note, late_minutes, wfh, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(employee_id, date) DO UPDATE SET check_in = excluded.check_in, method = excluded.method,
         lat = excluded.lat, lng = excluded.lng, selfie_url = excluded.selfie_url, note = excluded.note,
         late_minutes = excluded.late_minutes, wfh = excluded.wfh`,
    cid, emp.id, today, now, b.wfh ? 'WFH' : 'Present', b.method || 'gps', b.lat ?? null, b.lng ?? null,
    b.selfie_url || null, note, late, b.wfh ? 1 : 0, now);
  if (flagged) {
    run('INSERT INTO attendance_corrections (company_id, employee_id, date, requested_status, reason, status, created_at) VALUES (?,?,?,?,?,?,?)',
      cid, emp.id, today, 'Geofence review', note, 'Pending', now);
  }
  audit(cid, user.sub, 'attendance.checkin', 'attendance', emp.id, { date: today, late, flagged });
  return c.json(get('SELECT * FROM attendance WHERE company_id = ? AND employee_id = ? AND date = ?', cid, emp.id, today));
});

attendance.post('/attendance/check-out', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const emp = employeeForUser(user);
  if (!emp) return c.json({ error: 'No employee record linked to this login' }, 404);
  const today = dhakaDate();
  const row = get('SELECT * FROM attendance WHERE company_id = ? AND employee_id = ? AND date = ?', cid, emp.id, today);
  if (!row || !row.check_in) return c.json({ error: 'You have not checked in today' }, 400);
  const now = nowIso();
  const early = earlyMinutesFor(cid, emp.id, now);
  run('UPDATE attendance SET check_out = ?, early_minutes = ? WHERE id = ?', now, early, row.id);
  audit(cid, user.sub, 'attendance.checkout', 'attendance', emp.id, { date: today, early });
  return c.json(get('SELECT * FROM attendance WHERE id = ?', row.id));
});

// Manual attendance entry (admin/HR)
attendance.post('/attendance/manual', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json().catch(() => ({}));
  if (!b.employee_id || !b.date) return c.json({ error: 'Employee and date are required' }, 400);
  const status = b.status || 'Present';
  let late = 0;
  if (b.check_in) late = lateMinutesFor(cid, b.employee_id, b.check_in);
  run(`INSERT INTO attendance (company_id, employee_id, date, check_in, check_out, status, method, note, late_minutes, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(employee_id, date) DO UPDATE SET check_in = excluded.check_in, check_out = excluded.check_out,
         status = excluded.status, method = 'manual', note = excluded.note, late_minutes = excluded.late_minutes`,
    cid, b.employee_id, b.date, b.check_in || null, b.check_out || null, status, 'manual', b.note || null, late, nowIso());
  audit(cid, user.sub, 'attendance.manual', 'attendance', b.employee_id, b);
  return c.json(get('SELECT * FROM attendance WHERE company_id = ? AND employee_id = ? AND date = ?', cid, b.employee_id, b.date));
});

// Correction requests
attendance.post('/attendance/corrections', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const emp = employeeForUser(user);
  const b = await c.req.json().catch(() => ({}));
  const employeeId = emp ? emp.id : Number(b.employee_id);
  if (!employeeId || !b.date) return c.json({ error: 'Date is required' }, 400);
  const r = run(`INSERT INTO attendance_corrections (company_id, employee_id, date, requested_check_in, requested_check_out,
      requested_status, reason, status, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
    cid, employeeId, b.date, b.requested_check_in || null, b.requested_check_out || null,
    b.requested_status || null, b.reason || null, 'Pending', nowIso());
  audit(cid, user.sub, 'attendance.correction.request', 'attendance_correction', r.id, b);
  return c.json(get('SELECT * FROM attendance_corrections WHERE id = ?', r.id));
});

attendance.get('/attendance/corrections', (c) => {
  const cid = c.get('companyId');
  const emp = employeeForUser(c.get('user'));
  const admin = canApprove(c.get('user').role);
  const rows = admin
    ? all(`SELECT ac.*, e.name AS employee_name FROM attendance_corrections ac JOIN employees e ON e.id = ac.employee_id
           WHERE ac.company_id = ? ORDER BY ac.id DESC LIMIT 200`, cid)
    : all('SELECT * FROM attendance_corrections WHERE company_id = ? AND employee_id = ? ORDER BY id DESC',
        cid, emp?.id || 0);
  return c.json(rows);
});

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export default attendance;

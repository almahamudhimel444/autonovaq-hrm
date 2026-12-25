import { Hono } from 'hono';
import { all, get, run } from '../db.js';
import { nowIso, audit, getSetting, setSetting } from '../util.js';

// Company-scoped org setup: branches, departments, designations, shifts, holidays,
// leave types, settings, onboarding templates.
const org = new Hono();

function simpleCrud(route, table, fields, label) {
  org.get(`/${route}`, (c) => {
    const cid = c.get('companyId');
    return c.json(all(`SELECT * FROM ${table} WHERE company_id = ? AND deleted_at IS NULL ORDER BY id DESC`, cid));
  });
  org.post(`/${route}`, async (c) => {
    const cid = c.get('companyId');
    const b = await c.req.json().catch(() => ({}));
    const cols = fields.filter((f) => b[f] !== undefined);
    if (!cols.length) return c.json({ error: 'No fields provided' }, 400);
    const vals = cols.map((f) => b[f]);
    const r = run(
      `INSERT INTO ${table} (company_id, ${cols.join(', ')}) VALUES (${['?', ...cols.map(() => '?')].join(', ')})`,
      cid, ...vals
    );
    audit(cid, c.get('user').sub, `${label}.create`, table, r.id, b);
    return c.json(get(`SELECT * FROM ${table} WHERE id = ?`, r.id));
  });
  org.patch(`/${route}/:id`, async (c) => {
    const cid = c.get('companyId');
    const id = Number(c.req.param('id'));
    const b = await c.req.json().catch(() => ({}));
    const cols = fields.filter((f) => b[f] !== undefined);
    if (!cols.length) return c.json({ error: 'No fields provided' }, 400);
    run(
      `UPDATE ${table} SET ${cols.map((f) => `${f} = ?`).join(', ')} WHERE id = ? AND company_id = ?`,
      ...cols.map((f) => b[f]), id, cid
    );
    return c.json(get(`SELECT * FROM ${table} WHERE id = ? AND company_id = ?`, id, cid));
  });
  org.delete(`/${route}/:id`, (c) => {
    const cid = c.get('companyId');
    const id = Number(c.req.param('id'));
    // Move to this module's trash bin; it can be restored or deleted for good from Trash.
    run(`UPDATE ${table} SET deleted_at = ? WHERE id = ? AND company_id = ?`, nowIso(), id, cid);
    audit(cid, c.get('user').sub, `${label}.trash`, table, id, null);
    return c.json({ ok: true });
  });
}

simpleCrud('branches', 'branches', ['name', 'address', 'lat', 'lng', 'geofence_radius_m'], 'branch');
simpleCrud('departments', 'departments', ['name'], 'department');
simpleCrud('designations', 'designations', ['name'], 'designation');
simpleCrud('shifts', 'shifts', ['name', 'start_time', 'end_time', 'grace_minutes', 'weekly_off_days'], 'shift');
simpleCrud('holidays', 'holidays', ['date', 'name'], 'holiday');
simpleCrud('leave-types', 'leave_types', ['name', 'annual_quota', 'paid'], 'leaveType');

// Settings
org.get('/settings', (c) => {
  const cid = c.get('companyId');
  const rows = all('SELECT key, value_json FROM settings WHERE company_id = ?', cid);
  const out = {};
  for (const r of rows) out[r.key] = JSON.parse(r.value_json);
  return c.json(out);
});

org.put('/settings/:key', async (c) => {
  const cid = c.get('companyId');
  const key = c.req.param('key');
  const b = await c.req.json().catch(() => ({}));
  setSetting(cid, key, b);
  audit(cid, c.get('user').sub, 'settings.update', 'settings', key, b);
  return c.json({ key, value: b });
});

// Audit logs + login history
org.get('/audit-logs', (c) => {
  const cid = c.get('companyId');
  return c.json(all(`
    SELECT a.*, u.name AS user_name, u.email AS user_email
    FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
    WHERE a.company_id = ? ORDER BY a.id DESC LIMIT 300`, cid));
});

org.get('/login-history', (c) => {
  const cid = c.get('companyId');
  return c.json(all('SELECT * FROM login_history WHERE company_id = ? ORDER BY id DESC LIMIT 200', cid));
});

export default org;

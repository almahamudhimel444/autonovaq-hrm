import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { nowIso, audit } from '../util.js';
import { canApprove } from '../auth.js';

// One trash bin per module. Deletes are soft (deleted_at); records can be
// restored or removed for good. Payroll / money records are never deleted.
const trash = new Hono();

const MODULES = {
  employees: {
    table: 'employees',
    list: `SELECT id, name, code AS detail, deleted_at FROM employees WHERE company_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`,
    label: 'employees',
  },
  branches: { table: 'branches', list: `SELECT id, name, address AS detail, deleted_at FROM branches WHERE company_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`, label: 'branches' },
  departments: { table: 'departments', list: `SELECT id, name, NULL AS detail, deleted_at FROM departments WHERE company_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`, label: 'departments' },
  designations: { table: 'designations', list: `SELECT id, name, NULL AS detail, deleted_at FROM designations WHERE company_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`, label: 'designations' },
  shifts: { table: 'shifts', list: `SELECT id, name, start_time || '–' || end_time AS detail, deleted_at FROM shifts WHERE company_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`, label: 'shifts' },
  leave_types: { table: 'leave_types', list: `SELECT id, name, NULL AS detail, deleted_at FROM leave_types WHERE company_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`, label: 'leaveTypes' },
  holidays: { table: 'holidays', list: `SELECT id, name, date AS detail, deleted_at FROM holidays WHERE company_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`, label: 'holidays' },
  notices: { table: 'notices', list: `SELECT id, title AS name, substr(body, 1, 80) AS detail, deleted_at FROM notices WHERE company_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`, label: 'notices' },
  jobs: { table: 'jobs', list: `SELECT id, title AS name, location AS detail, deleted_at FROM jobs WHERE company_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`, label: 'jobs' },
  applicants: { table: 'applicants', list: `SELECT id, name, email AS detail, deleted_at FROM applicants WHERE company_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`, label: 'applicants' },
  assets: { table: 'assets', list: `SELECT id, name, tag AS detail, deleted_at FROM assets WHERE company_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`, label: 'assets' },
  tickets: { table: 'tickets', list: `SELECT id, subject AS name, category AS detail, deleted_at FROM tickets WHERE company_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC`, label: 'helpdesk' },
};

function block(msg) {
  const e = new Error(msg);
  e.status = 400;
  return e;
}

trash.get('/trash', (c) => {
  const cid = c.get('companyId');
  if (!canApprove(c.get('user').role)) return c.json({ error: 'Not allowed' }, 403);
  const moduleKey = c.req.query('module');
  if (!moduleKey) {
    const counts = {};
    for (const [key, m] of Object.entries(MODULES)) {
      counts[key] = get(`SELECT COUNT(*) AS n FROM ${m.table} WHERE company_id = ? AND deleted_at IS NOT NULL`, cid).n;
    }
    return c.json({ modules: Object.entries(MODULES).map(([key, m]) => ({ key, label: m.label, count: counts[key] })) });
  }
  const m = MODULES[moduleKey];
  if (!m) return c.json({ error: 'Unknown module' }, 400);
  return c.json({ module: moduleKey, label: m.label, rows: all(m.list, cid) });
});

trash.post('/trash/:module/:id/restore', (c) => {
  const cid = c.get('companyId');
  if (!canApprove(c.get('user').role)) return c.json({ error: 'Not allowed' }, 403);
  const m = MODULES[c.req.param('module')];
  const id = Number(c.req.param('id'));
  if (!m) return c.json({ error: 'Unknown module' }, 400);
  const row = get(`SELECT * FROM ${m.table} WHERE id = ? AND company_id = ? AND deleted_at IS NOT NULL`, id, cid);
  if (!row) return c.json({ error: 'Item not found in trash' }, 404);
  tx(() => {
    if (m.table === 'employees') {
      run("UPDATE employees SET deleted_at = NULL, status = 'Active' WHERE id = ? AND company_id = ?", id, cid);
      run("UPDATE users SET status = 'active' WHERE employee_id = ? AND company_id = ?", id, cid);
    } else {
      run(`UPDATE ${m.table} SET deleted_at = NULL WHERE id = ? AND company_id = ?`, id, cid);
    }
    audit(cid, c.get('user').sub, 'trash.restore', m.table, id, null);
  });
  return c.json({ ok: true });
});

trash.delete('/trash/:module/:id', (c) => {
  const cid = c.get('companyId');
  if (!canApprove(c.get('user').role)) return c.json({ error: 'Not allowed' }, 403);
  const m = MODULES[c.req.param('module')];
  const id = Number(c.req.param('id'));
  if (!m) return c.json({ error: 'Unknown module' }, 400);
  const row = get(`SELECT * FROM ${m.table} WHERE id = ? AND company_id = ? AND deleted_at IS NOT NULL`, id, cid);
  if (!row) return c.json({ error: 'Item not found in trash' }, 404);
  try {
    tx(() => {
      if (m.table === 'employees') {
        const money =
          get('SELECT COUNT(*) AS n FROM payroll_items WHERE employee_id = ? AND company_id = ?', id, cid).n +
          get('SELECT COUNT(*) AS n FROM bonuses WHERE employee_id = ? AND company_id = ?', id, cid).n +
          get('SELECT COUNT(*) AS n FROM expense_requests WHERE employee_id = ? AND company_id = ?', id, cid).n +
          get('SELECT COUNT(*) AS n FROM advance_salaries WHERE employee_id = ? AND company_id = ?', id, cid).n +
          get('SELECT COUNT(*) AS n FROM employee_loans WHERE employee_id = ? AND company_id = ?', id, cid).n;
        if (money > 0) throw block('This employee has payroll or money records. Money records are never deleted, so this employee stays in the trash.');
        const other =
          get('SELECT COUNT(*) AS n FROM attendance WHERE employee_id = ? AND company_id = ?', id, cid).n +
          get('SELECT COUNT(*) AS n FROM leave_requests WHERE employee_id = ? AND company_id = ?', id, cid).n +
          get('SELECT COUNT(*) AS n FROM attendance_corrections WHERE employee_id = ? AND company_id = ?', id, cid).n;
        if (other > 0) throw block('This employee has attendance or leave records. Keep this employee in the trash to keep those records.');
        run("DELETE FROM users WHERE employee_id = ? AND company_id = ? AND role = 'employee'", id, cid);
        run('DELETE FROM employee_custom_values WHERE employee_id = ? AND company_id = ?', id, cid);
        run('DELETE FROM employee_documents WHERE employee_id = ? AND company_id = ?', id, cid);
        run('DELETE FROM onboarding_tasks WHERE employee_id = ? AND company_id = ?', id, cid);
        run('DELETE FROM employee_history WHERE employee_id = ? AND company_id = ?', id, cid);
        run('DELETE FROM employees WHERE id = ? AND company_id = ?', id, cid);
      } else if (m.table === 'branches') {
        if (get('SELECT COUNT(*) AS n FROM employees WHERE branch_id = ? AND company_id = ?', id, cid).n > 0) throw block('Some employees still use this branch.');
        run('DELETE FROM branches WHERE id = ? AND company_id = ?', id, cid);
      } else if (m.table === 'departments') {
        if (get('SELECT COUNT(*) AS n FROM employees WHERE department_id = ? AND company_id = ?', id, cid).n > 0) throw block('Some employees still use this department.');
        run('DELETE FROM departments WHERE id = ? AND company_id = ?', id, cid);
      } else if (m.table === 'designations') {
        if (get('SELECT COUNT(*) AS n FROM employees WHERE designation_id = ? AND company_id = ?', id, cid).n > 0) throw block('Some employees still use this designation.');
        run('DELETE FROM designations WHERE id = ? AND company_id = ?', id, cid);
      } else if (m.table === 'shifts') {
        if (get('SELECT COUNT(*) AS n FROM employees WHERE shift_id = ? AND company_id = ?', id, cid).n > 0) throw block('Some employees still use this shift.');
        run('DELETE FROM shifts WHERE id = ? AND company_id = ?', id, cid);
      } else if (m.table === 'leave_types') {
        if (get('SELECT COUNT(*) AS n FROM leave_requests WHERE leave_type_id = ? AND company_id = ?', id, cid).n > 0) throw block('Leave requests still use this leave type. Keep it in the trash.');
        run('DELETE FROM leave_balances WHERE leave_type_id = ? AND company_id = ?', id, cid);
        run('DELETE FROM leave_types WHERE id = ? AND company_id = ?', id, cid);
      } else if (m.table === 'notices') {
        run('DELETE FROM notice_reads WHERE notice_id = ?', id);
        run('DELETE FROM notices WHERE id = ? AND company_id = ?', id, cid);
      } else if (m.table === 'jobs') {
        if (get('SELECT COUNT(*) AS n FROM applicants WHERE job_id = ? AND company_id = ?', id, cid).n > 0) throw block('Applicants are linked to this job. Keep it in the trash.');
        run('DELETE FROM jobs WHERE id = ? AND company_id = ?', id, cid);
      } else if (m.table === 'tickets') {
        run('DELETE FROM ticket_replies WHERE ticket_id = ? AND company_id = ?', id, cid);
        run('DELETE FROM tickets WHERE id = ? AND company_id = ?', id, cid);
      } else {
        run(`DELETE FROM ${m.table} WHERE id = ? AND company_id = ?`, id, cid);
      }
      audit(cid, c.get('user').sub, 'trash.purge', m.table, id, null);
    });
  } catch (e) {
    return c.json({ error: e.message }, e.status || 400);
  }
  return c.json({ ok: true });
});

export default trash;

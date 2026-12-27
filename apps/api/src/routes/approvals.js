import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { nowIso, audit, dhakaMonth, workingDays, getSetting } from '../util.js';
import { canApprove, employeeForUser } from '../auth.js';
import { applyApprovedLeave } from './leave.js';
import { lateMinutesFor, earlyMinutesFor } from './attendance.js';
import { notifyEmployee } from '../notify.js';

const approvals = new Hono();

const DECISION_LABELS = {
  leave: 'Leave request', attendance_correction: 'Attendance correction', expense: 'Expense request',
  advance: 'Advance salary request', loan: 'Loan request', bonus: 'Bonus',
};
function notifyDecision(cid, type, row, decision, note) {
  const label = DECISION_LABELS[type] || type;
  notifyEmployee(cid, row.employee_id, {
    type: 'approval',
    title: `${label} ${decision.toLowerCase()}`,
    body: note || null,
    link: '/app/approvals',
  });
}

function balanceFor(cid, employeeId, leaveTypeId, year) {
  let row = get('SELECT * FROM leave_balances WHERE company_id = ? AND employee_id = ? AND leave_type_id = ? AND year = ?',
    cid, employeeId, leaveTypeId, year);
  if (!row) {
    const lt = get('SELECT * FROM leave_types WHERE id = ?', leaveTypeId);
    const r = run('INSERT INTO leave_balances (company_id, employee_id, leave_type_id, year, allocated, used) VALUES (?,?,?,?,?,0)',
      cid, employeeId, leaveTypeId, year, Number(lt?.annual_quota || 0));
    row = get('SELECT * FROM leave_balances WHERE id = ?', r.id);
  }
  return row;
}

// Unified Approval Inbox
approvals.get('/approvals', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const admin = canApprove(user.role);
  const emp = employeeForUser(user);
  const items = [];

  const leaveRows = all(`SELECT lr.*, e.name AS employee_name, lt.name AS leave_type_name
    FROM leave_requests lr JOIN employees e ON e.id = lr.employee_id JOIN leave_types lt ON lt.id = lr.leave_type_id
    WHERE lr.company_id = ? ${admin ? '' : 'AND lr.employee_id = ?'} ORDER BY lr.id DESC LIMIT 150`,
    ...(admin ? [cid] : [cid, emp?.id || 0]));
  for (const r of leaveRows) items.push({
    key: `leave:${r.id}`, type: 'leave', id: r.id, employee_id: r.employee_id, employee_name: r.employee_name,
    title: `${r.leave_type_name} (${r.from_date} → ${r.to_date})`,
    subtitle: `${r.days} day(s) · ${r.pay_type === 'unpaid' ? 'Unpaid' : 'Paid'} · ${r.reason || ''}`,
    status: r.status, created_at: r.created_at, amount_minor: null, requester_user: null,
  });

  const corrRows = all(`SELECT ac.*, e.name AS employee_name FROM attendance_corrections ac
    JOIN employees e ON e.id = ac.employee_id WHERE ac.company_id = ? ${admin ? '' : 'AND ac.employee_id = ?'} ORDER BY ac.id DESC LIMIT 150`,
    ...(admin ? [cid] : [cid, emp?.id || 0]));
  for (const r of corrRows) items.push({
    key: `attendance_correction:${r.id}`, type: 'attendance_correction', id: r.id, employee_id: r.employee_id,
    employee_name: r.employee_name, title: `Attendance correction · ${r.date}`,
    subtitle: `${r.requested_check_in || '-'} → ${r.requested_check_out || '-'} · ${r.reason || ''}`,
    status: r.status, created_at: r.created_at,
  });

  const expRows = all(`SELECT x.*, e.name AS employee_name FROM expense_requests x
    JOIN employees e ON e.id = x.employee_id WHERE x.company_id = ? ${admin ? '' : 'AND x.employee_id = ?'} ORDER BY x.id DESC LIMIT 150`,
    ...(admin ? [cid] : [cid, emp?.id || 0]));
  for (const r of expRows) items.push({
    key: `expense:${r.id}`, type: 'expense', id: r.id, employee_id: r.employee_id, employee_name: r.employee_name,
    title: `Expense · ${r.category}`, subtitle: `${(r.amount_minor / 100).toFixed(2)} BDT · ${r.description || ''}`,
    status: r.status, created_at: r.created_at, amount_minor: r.amount_minor,
  });

  const advRows = all(`SELECT a.*, e.name AS employee_name FROM advance_salaries a
    JOIN employees e ON e.id = a.employee_id WHERE a.company_id = ? ${admin ? '' : 'AND a.employee_id = ?'} ORDER BY a.id DESC LIMIT 100`,
    ...(admin ? [cid] : [cid, emp?.id || 0]));
  for (const r of advRows) items.push({
    key: `advance:${r.id}`, type: 'advance', id: r.id, employee_id: r.employee_id, employee_name: r.employee_name,
    title: `Advance salary · ${r.month || dhakaMonth()}`, subtitle: `${(r.amount_minor / 100).toFixed(2)} BDT · ${r.reason || ''}`,
    status: r.status, created_at: r.created_at, amount_minor: r.amount_minor,
  });

  const loanRows = all(`SELECT l.*, e.name AS employee_name FROM employee_loans l
    JOIN employees e ON e.id = l.employee_id WHERE l.company_id = ? ${admin ? '' : 'AND l.employee_id = ?'} ORDER BY l.id DESC LIMIT 100`,
    ...(admin ? [cid] : [cid, emp?.id || 0]));
  for (const r of loanRows) items.push({
    key: `loan:${r.id}`, type: 'loan', id: r.id, employee_id: r.employee_id, employee_name: r.employee_name,
    title: `Loan · ${(r.principal_minor / 100).toFixed(2)} BDT`, subtitle: `Installment ${(r.installment_minor / 100).toFixed(2)} BDT · ${r.reason || ''}`,
    status: r.status, created_at: r.created_at, amount_minor: r.principal_minor,
  });

  const bonusRows = all(`SELECT b.*, e.name AS employee_name FROM bonuses b
    JOIN employees e ON e.id = b.employee_id WHERE b.company_id = ? ${admin ? '' : 'AND b.employee_id = ?'} ORDER BY b.id DESC LIMIT 100`,
    ...(admin ? [cid] : [cid, emp?.id || 0]));
  for (const r of bonusRows) items.push({
    key: `bonus:${r.id}`, type: 'bonus', id: r.id, employee_id: r.employee_id, employee_name: r.employee_name,
    title: `${r.kind === 'eid' ? 'Eid bonus' : 'Monthly bonus'} · ${r.month}`,
    subtitle: `${(r.amount_minor / 100).toFixed(2)} BDT${r.calc_type === 'percent' ? ` (${r.percent}% of basic)` : ''} · ${r.reason || ''}`,
    status: r.status, created_at: r.created_at, amount_minor: r.amount_minor,
  });

  items.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return c.json(items);
});

approvals.post('/approvals/decide', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'You do not have approval permission' }, 403);
  const b = await c.req.json().catch(() => ({}));
  const { type, id } = b;
  const decision = b.decision === 'Approved' ? 'Approved' : b.decision === 'Rejected' ? 'Rejected' : null;
  if (!type || !id || !decision) return c.json({ error: 'type, id and decision are required' }, 400);
  const note = b.note || null;

  try {
    const out = tx(() => {
      const actor = user.sub;
      const now = nowIso();
      const decided = { status: decision, decided_by: actor, decided_at: now, decision_note: note };

      if (type === 'leave') {
        const r = get('SELECT * FROM leave_requests WHERE id = ? AND company_id = ?', id, cid);
        if (!r) throw new Error('Request not found');
        if (r.status !== 'Pending') throw new Error('Already decided');
        const emp = get('SELECT user_id FROM employees WHERE id = ?', r.employee_id);
        if (emp?.user_id === actor) throw new Error('You cannot approve your own request');
        run('UPDATE leave_requests SET status = ?, decided_by = ?, decided_at = ?, decision_note = ? WHERE id = ?',
          decision, actor, now, note, id);
        if (decision === 'Approved') {
          applyApprovedLeave(cid, r, actor);
        }
        audit(cid, actor, `leave.${decision.toLowerCase()}`, 'leave_request', id, { note });
        notifyDecision(cid, 'leave', r, decision, note);
        return { ok: true };
      }

      if (type === 'attendance_correction') {
        const r = get('SELECT * FROM attendance_corrections WHERE id = ? AND company_id = ?', id, cid);
        if (!r) throw new Error('Request not found');
        if (r.status !== 'Pending') throw new Error('Already decided');
        const emp = get('SELECT user_id FROM employees WHERE id = ?', r.employee_id);
        if (emp?.user_id === actor) throw new Error('You cannot approve your own request');
        run('UPDATE attendance_corrections SET status = ?, decided_by = ?, decided_at = ?, decision_note = ? WHERE id = ?',
          decision, actor, now, note, id);
        if (decision === 'Approved') {
          const existing = get('SELECT * FROM attendance WHERE company_id = ? AND employee_id = ? AND date = ?', cid, r.employee_id, r.date);
          const ci = r.requested_check_in || existing?.check_in || null;
          const co = r.requested_check_out || existing?.check_out || null;
          const status = r.requested_status || existing?.status || 'Present';
          const late = status === 'Absent' || !ci ? 0 : lateMinutesFor(cid, r.employee_id, ci);
          const early = co ? earlyMinutesFor(cid, r.employee_id, co) : 0;
          run(`INSERT INTO attendance (company_id, employee_id, date, check_in, check_out, status, method, note, late_minutes, early_minutes, created_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?)
               ON CONFLICT(employee_id, date) DO UPDATE SET check_in = excluded.check_in, check_out = excluded.check_out,
                 status = excluded.status, method = 'correction', note = excluded.note,
                 late_minutes = excluded.late_minutes, early_minutes = excluded.early_minutes`,
            cid, r.employee_id, r.date, ci, co, status, 'correction', note || r.reason, late, early, now);
        }
        audit(cid, actor, `attendanceCorrection.${decision.toLowerCase()}`, 'attendance_correction', id, { note });
        notifyDecision(cid, 'attendance_correction', r, decision, note);
        return { ok: true };
      }

      if (type === 'expense') {
        const r = get('SELECT * FROM expense_requests WHERE id = ? AND company_id = ?', id, cid);
        if (!r) throw new Error('Request not found');
        if (r.status !== 'Pending') throw new Error('Already decided');
        run('UPDATE expense_requests SET status = ?, decided_by = ?, decided_at = ?, decision_note = ? WHERE id = ?',
          decision, actor, now, note, id);
        audit(cid, actor, `expense.${decision.toLowerCase()}`, 'expense_request', id, { note });
        notifyDecision(cid, 'expense', r, decision, note);
        return { ok: true };
      }

      if (type === 'advance') {
        const r = get('SELECT * FROM advance_salaries WHERE id = ? AND company_id = ?', id, cid);
        if (!r) throw new Error('Request not found');
        if (r.status !== 'Pending') throw new Error('Already decided');
        run('UPDATE advance_salaries SET status = ?, decided_by = ?, decided_at = ? WHERE id = ?', decision, actor, now, id);
        audit(cid, actor, `advance.${decision.toLowerCase()}`, 'advance_salary', id, { note });
        notifyDecision(cid, 'advance', r, decision, note);
        return { ok: true };
      }

      if (type === 'loan') {
        const r = get('SELECT * FROM employee_loans WHERE id = ? AND company_id = ?', id, cid);
        if (!r) throw new Error('Request not found');
        if (r.status !== 'Pending') throw new Error('Already decided');
        run('UPDATE employee_loans SET status = ?, decided_by = ?, decided_at = ? WHERE id = ?', decision, actor, now, id);
        audit(cid, actor, `loan.${decision.toLowerCase()}`, 'employee_loan', id, { note });
        notifyDecision(cid, 'loan', r, decision, note);
        return { ok: true };
      }

      if (type === 'bonus') {
        const r = get('SELECT * FROM bonuses WHERE id = ? AND company_id = ?', id, cid);
        if (!r) throw new Error('Request not found');
        if (r.status !== 'Pending') throw new Error('Already decided');
        if (decision === 'Approved') {
          const budget = getSetting(cid, 'bonusBudget', { allocatedMinor: 0 });
          const allocated = Number(budget.allocatedMinor || 0);
          if (allocated > 0) {
            const spent = get("SELECT COALESCE(SUM(amount_minor),0) AS s FROM bonuses WHERE company_id = ? AND month = ? AND status = 'Approved'", cid, r.month).s;
            if (spent + r.amount_minor > allocated) {
              throw new Error(`Bonus budget exceeded. Allocated ${(allocated / 100).toFixed(0)} BDT, spent ${(spent / 100).toFixed(0)} BDT`);
            }
          }
        }
        run('UPDATE bonuses SET status = ?, approved_by = CASE WHEN ?=1 THEN ? ELSE NULL END, approved_at = CASE WHEN ?=1 THEN ? ELSE NULL END WHERE id = ?',
          decision, decision === 'Approved' ? 1 : 0, actor, decision === 'Approved' ? 1 : 0, now, id);
        audit(cid, actor, `bonus.${decision.toLowerCase()}`, 'bonus', id, { note });
        notifyDecision(cid, 'bonus', r, decision, note);
        return { ok: true };
      }

      throw new Error('Unknown approval type');
    });
    return c.json(out);
  } catch (e) {
    return c.json({ error: e.message }, 400);
  }
});

export default approvals;

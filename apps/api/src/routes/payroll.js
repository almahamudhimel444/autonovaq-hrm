import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { nowIso, audit, dhakaMonth, toMinor, getSetting, csvResponse, workingDays } from '../util.js';
import { canApprove, employeeForUser } from '../auth.js';
import { notifyRole } from '../notify.js';

const payroll = new Hono();

export function calcTax(slabs, annualMinor) {
  if (!Array.isArray(slabs) || !slabs.length) return 0;
  const sorted = [...slabs].sort((a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity));
  let remaining = annualMinor;
  let prev = 0;
  let tax = 0;
  for (const s of sorted) {
    if (remaining <= 0) break;
    const upper = s.upTo == null || s.upTo === '' ? Infinity : Number(s.upTo) * 100;
    const portion = Math.min(remaining, upper - prev);
    if (portion > 0) tax += portion * Number(s.rate || 0) / 100;
    remaining -= portion;
    prev = upper;
  }
  return Math.round(tax / 12);
}

function monthRange(month) {
  const start = `${month}-01`;
  const end = `${month}-31`;
  return [start, end];
}

function calcItem(cid, emp, month, overrides = {}) {
  const p = getSetting(cid, 'payroll', {});
  const basic = emp.basic_salary_minor;
  const house = emp.house_rent_minor;
  const medical = emp.medical_minor;
  const transport = emp.transport_minor;
  const other = emp.other_allowance_minor;
  const grossBase = basic + house + medical + transport + other;
  const overtime = overrides.overtime !== undefined ? Number(overrides.overtime) : 0;
  const festival = overrides.festival_bonus !== undefined ? Number(overrides.festival_bonus) : 0;
  const monthlyBonus = get(
    "SELECT COALESCE(SUM(amount_minor),0) AS s FROM bonuses WHERE company_id = ? AND employee_id = ? AND month = ? AND status = 'Approved' AND COALESCE(kind, 'regular') != 'eid'",
    cid, emp.id, month
  ).s;
  // Eid bonus is a festival bonus and is added separately in the payslip.
  const eidBonus = get(
    "SELECT COALESCE(SUM(amount_minor),0) AS s FROM bonuses WHERE company_id = ? AND employee_id = ? AND month = ? AND status = 'Approved' AND kind = 'eid'",
    cid, emp.id, month
  ).s;
  const gross = grossBase + overtime + Number(festival) + Number(eidBonus) + Number(monthlyBonus);

  const [start, end] = monthRange(month);
  // Absent days, but never count a day that is covered by an approved leave request.
  const approvedLeaves = all(
    "SELECT from_date, to_date FROM leave_requests WHERE company_id = ? AND employee_id = ? AND status = 'Approved' AND from_date <= ? AND to_date >= ?",
    cid, emp.id, end, start
  );
  const onApprovedLeave = (date) => approvedLeaves.some((l) => date >= l.from_date && date <= l.to_date);
  const absentDays = all(
    "SELECT date FROM attendance WHERE company_id = ? AND employee_id = ? AND date >= ? AND date <= ? AND status = 'Absent'",
    cid, emp.id, start, end
  ).filter((a) => !onApprovedLeave(a.date)).length;
  const lateDays = get(
    "SELECT COUNT(*) AS n FROM attendance WHERE company_id = ? AND employee_id = ? AND date >= ? AND date <= ? AND late_minutes > 0",
    cid, emp.id, start, end
  ).n;
  // Unpaid approved leave days in this month are deducted (paid leave is never deducted).
  const weeklyOff = getSetting(cid, 'weeklyOffDays', [5]);
  let unpaidLeaveDays = 0;
  const unpaidLeaves = all(
    "SELECT from_date, to_date FROM leave_requests WHERE company_id = ? AND employee_id = ? AND status = 'Approved' AND COALESCE(pay_type, 'paid') = 'unpaid' AND from_date <= ? AND to_date >= ?",
    cid, emp.id, end, start
  );
  for (const l of unpaidLeaves) {
    const s = l.from_date > start ? l.from_date : start;
    const e = l.to_date < end ? l.to_date : end;
    unpaidLeaveDays += workingDays(cid, s, e, weeklyOff);
  }
  const dailyRate = Math.round(grossBase / 30);
  const absentDeduction = (p.absentDeductionMode === 'none') ? 0 : absentDays * dailyRate;
  const lateDeduction = lateDays * Number(p.lateDeductionMinor || 0);
  const unpaidLeaveDeduction = unpaidLeaveDays * dailyRate;

  const advances = get(
    "SELECT COALESCE(SUM(amount_minor),0) AS s FROM advance_salaries WHERE company_id = ? AND employee_id = ? AND status = 'Approved' AND recovery_done = 0 AND (month = ? OR month IS NULL)",
    cid, emp.id, month
  ).s;
  const loans = all("SELECT * FROM employee_loans WHERE company_id = ? AND employee_id = ? AND status = 'Approved' AND remaining_minor > 0", cid, emp.id);
  let loanDeduction = 0;
  for (const l of loans) loanDeduction += Math.min(l.installment_minor, l.remaining_minor);

  const pfEmployee = Math.round(basic * Number(p.pfEmployeeRate || 0) / 100);
  const tax = calcTax(p.taxSlabs, gross * 12);
  const otherDeduction = overrides.other_deduction !== undefined ? Number(overrides.other_deduction) : 0;
  const totalDeduction = absentDeduction + lateDeduction + unpaidLeaveDeduction + advances + loanDeduction + tax + pfEmployee + otherDeduction;
  const net = gross - totalDeduction;

  return {
    basic, house_rent: house, medical, transport, other_allowance: other,
    overtime, festival_bonus: Number(festival) + Number(eidBonus), monthly_bonus: Number(monthlyBonus),
    gross,
    absent_deduction: absentDeduction + lateDeduction + unpaidLeaveDeduction,
    advance_deduction: advances,
    loan_deduction: loanDeduction,
    tax, pf_employee: pfEmployee, other_deduction: otherDeduction,
    net,
    details: {
      absentDays, lateDays, lateDeduction, unpaidLeaveDays, unpaidLeaveDeduction, dailyRate,
      pfCompanyMinor: Math.round(basic * Number(p.pfCompanyRate || 0) / 100),
      overtimeRateMinor: Number(p.overtimeRateMinor || 0),
      attendanceDeductionMode: p.absentDeductionMode || 'daily',
    },
  };
}

function saveItem(cid, runId, emp, month, overrides = {}) {
  const c = calcItem(cid, emp, month, overrides);
  run(`INSERT INTO payroll_items (company_id, run_id, employee_id, basic, house_rent, medical, transport, other_allowance,
        overtime, festival_bonus, monthly_bonus, gross, absent_deduction, advance_deduction, loan_deduction, tax, pf_employee,
        other_deduction, net, details_json)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(run_id, employee_id) DO UPDATE SET basic=excluded.basic, house_rent=excluded.house_rent,
        medical=excluded.medical, transport=excluded.transport, other_allowance=excluded.other_allowance,
        overtime=excluded.overtime, festival_bonus=excluded.festival_bonus, monthly_bonus=excluded.monthly_bonus,
        gross=excluded.gross, absent_deduction=excluded.absent_deduction, advance_deduction=excluded.advance_deduction,
        loan_deduction=excluded.loan_deduction, tax=excluded.tax, pf_employee=excluded.pf_employee,
        other_deduction=excluded.other_deduction, net=excluded.net, details_json=excluded.details_json`,
    cid, runId, emp.id, c.basic, c.house_rent, c.medical, c.transport, c.other_allowance, c.overtime, c.festival_bonus,
    c.monthly_bonus, c.gross, c.absent_deduction, c.advance_deduction, c.loan_deduction, c.tax, c.pf_employee,
    c.other_deduction, c.net, JSON.stringify(c.details));
  return c;
}

// Recalculate an employee's item in any Draft payroll run for the month (e.g. after a leave is approved).
export function refreshDraftPayrollForEmployee(cid, employeeId, month) {
  const emp = get('SELECT * FROM employees WHERE id = ? AND company_id = ?', employeeId, cid);
  if (!emp) return;
  const drafts = all("SELECT * FROM payroll_runs WHERE company_id = ? AND month = ? AND status = 'Draft'", cid, month);
  for (const runRow of drafts) {
    const existing = get('SELECT overtime, festival_bonus, other_deduction FROM payroll_items WHERE run_id = ? AND employee_id = ?', runRow.id, employeeId);
    if (!existing) continue;
    saveItem(cid, runRow.id, emp, month, { overtime: existing.overtime, festival_bonus: existing.festival_bonus, other_deduction: existing.other_deduction });
  }
}

payroll.get('/payroll/runs', (c) => {
  const cid = c.get('companyId');
  const rows = all(`
    SELECT r.*, (SELECT COUNT(*) FROM payroll_items i WHERE i.run_id = r.id) AS employee_count,
           (SELECT COALESCE(SUM(net),0) FROM payroll_items i WHERE i.run_id = r.id) AS total_net,
           (SELECT COALESCE(SUM(gross),0) FROM payroll_items i WHERE i.run_id = r.id) AS total_gross
    FROM payroll_runs r WHERE r.company_id = ? ORDER BY r.month DESC`, cid);
  return c.json(rows);
});

payroll.get('/payroll/runs/:id', (c) => {
  const cid = c.get('companyId');
  const id = Number(c.req.param('id'));
  const runRow = get('SELECT * FROM payroll_runs WHERE id = ? AND company_id = ?', id, cid);
  if (!runRow) return c.json({ error: 'Payroll run not found' }, 404);
  const items = all(`
    SELECT i.*, e.name AS employee_name, e.code AS employee_code, e.bank_account, e.bkash_number, e.designation_id
    FROM payroll_items i JOIN employees e ON e.id = i.employee_id
    WHERE i.run_id = ? AND i.company_id = ? ORDER BY e.name`, id, cid);
  return c.json({ ...runRow, items });
});

payroll.post('/payroll/runs', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json().catch(() => ({}));
  const month = b.month || dhakaMonth();
  if (!/^\d{4}-\d{2}$/.test(month)) return c.json({ error: 'Month must be YYYY-MM' }, 400);
  if (get('SELECT id FROM payroll_runs WHERE company_id = ? AND month = ?', cid, month)) {
    return c.json({ error: 'Payroll for this month already exists' }, 409);
  }
  const runId = tx(() => {
    const r = run("INSERT INTO payroll_runs (company_id, month, status, note, created_by, created_at) VALUES (?,?,?,?,?,?)",
      cid, month, 'Draft', b.note || null, user.sub, nowIso());
    const emps = all("SELECT * FROM employees WHERE company_id = ? AND deleted_at IS NULL AND status != 'Resigned'", cid);
    for (const e of emps) saveItem(cid, r.id, e, month, {});
    audit(cid, user.sub, 'payroll.create', 'payroll_run', r.id, { month });
    return r.id;
  });
  return c.json(get('SELECT * FROM payroll_runs WHERE id = ?', runId));
});

payroll.post('/payroll/runs/:id/process', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const runRow = get('SELECT * FROM payroll_runs WHERE id = ? AND company_id = ?', id, cid);
  if (!runRow) return c.json({ error: 'Payroll run not found' }, 404);
  if (runRow.status === 'Processed' || runRow.status === 'Paid') {
    return c.json({ error: 'Payroll already processed' }, 409);
  }
  tx(() => {
    const emps = all("SELECT * FROM employees WHERE company_id = ? AND deleted_at IS NULL AND status != 'Resigned'", cid);
    for (const e of emps) {
      const existing = get('SELECT overtime, festival_bonus, other_deduction FROM payroll_items WHERE run_id = ? AND employee_id = ?', id, e.id);
      saveItem(cid, id, e, runRow.month, existing ? { overtime: existing.overtime, festival_bonus: existing.festival_bonus, other_deduction: existing.other_deduction } : {});
    }
    // recover advances for this month
    run("UPDATE advance_salaries SET recovery_done = 1 WHERE company_id = ? AND status = 'Approved' AND recovery_done = 0 AND (month = ? OR month IS NULL)", cid, runRow.month);
    // reduce loans by installment
    const loans = all("SELECT * FROM employee_loans WHERE company_id = ? AND status = 'Approved' AND remaining_minor > 0", cid);
    for (const l of loans) {
      const rem = Math.max(0, l.remaining_minor - l.installment_minor);
      run('UPDATE employee_loans SET remaining_minor = ?, status = ? WHERE id = ?', rem, rem === 0 ? 'Closed' : 'Approved', l.id);
    }
    run("UPDATE payroll_runs SET status = 'Processed', processed_at = ? WHERE id = ?", nowIso(), id);
    audit(cid, user.sub, 'payroll.process', 'payroll_run', id, { month: runRow.month });
  });
  return c.json(get('SELECT * FROM payroll_runs WHERE id = ?', id));
});

payroll.post('/payroll/runs/:id/pay', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const runRow = get('SELECT * FROM payroll_runs WHERE id = ? AND company_id = ?', id, cid);
  if (!runRow) return c.json({ error: 'Payroll run not found' }, 404);
  if (runRow.status === 'Draft') return c.json({ error: 'Process the payroll before recording payment' }, 400);
  const now = nowIso();
  run('UPDATE payroll_items SET paid_at = ? WHERE run_id = ? AND company_id = ?', now, id, cid);
  run("UPDATE payroll_runs SET status = 'Paid' WHERE id = ?", id);
  audit(cid, user.sub, 'payroll.markPaid', 'payroll_run', id, { month: runRow.month });
  notifyRole(cid, ['employee'], {
    type: 'payroll', title: `Salary paid · ${runRow.month}`,
    body: 'Your salary is marked as paid. Open Payroll to view and print your payslip.',
    link: '/app/payroll',
  });
  return c.json(get('SELECT * FROM payroll_runs WHERE id = ?', id));
});

payroll.patch('/payroll/items/:id', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const item = get('SELECT * FROM payroll_items WHERE id = ? AND company_id = ?', id, cid);
  if (!item) return c.json({ error: 'Payroll item not found' }, 404);
  const runRow = get('SELECT * FROM payroll_runs WHERE id = ?', item.run_id);
  if (runRow.status === 'Paid') return c.json({ error: 'Paid payroll cannot be changed' }, 400);
  const b = await c.req.json().catch(() => ({}));
  const overrides = {
    overtime: b.overtime !== undefined ? toMinor(b.overtime) : item.overtime,
    festival_bonus: b.festival_bonus !== undefined ? toMinor(b.festival_bonus) : item.festival_bonus,
    other_deduction: b.other_deduction !== undefined ? toMinor(b.other_deduction) : item.other_deduction,
  };
  const emp = get('SELECT * FROM employees WHERE id = ?', item.employee_id);
  saveItem(cid, item.run_id, emp, runRow.month, overrides);
  audit(cid, user.sub, 'payroll.item.correct', 'payroll_item', id, { before: { net: item.net }, after: overrides, runStatus: runRow.status });
  return c.json(get('SELECT * FROM payroll_items WHERE id = ?', id));
});

payroll.get('/payroll/items/:id', (c) => {
  const cid = c.get('companyId');
  const id = Number(c.req.param('id'));
  const item = get(`SELECT i.*, e.name AS employee_name, e.code AS employee_code, e.designation_id, e.department_id,
      d.name AS department_name, g.name AS designation_name, e.bank_account, e.bkash_number
    FROM payroll_items i JOIN employees e ON e.id = i.employee_id
    LEFT JOIN departments d ON d.id = e.department_id LEFT JOIN designations g ON g.id = e.designation_id
    WHERE i.id = ? AND i.company_id = ?`, id, cid);
  if (!item) return c.json({ error: 'Not found' }, 404);
  const runRow = get('SELECT * FROM payroll_runs WHERE id = ?', item.run_id);
  const company = get('SELECT id, name, logo_url FROM companies WHERE id = ?', cid);
  const profile = getSetting(cid, 'companyProfile', {});
  return c.json({ item, run: runRow, company, profile, details: JSON.parse(item.details_json || '{}') });
});

payroll.get('/payroll/export', (c) => {
  const cid = c.get('companyId');
  const runId = Number(c.req.query('runId'));
  const kind = c.req.query('kind') === 'bkash' ? 'bkash' : 'bank';
  const runRow = get('SELECT * FROM payroll_runs WHERE id = ? AND company_id = ?', runId, cid);
  if (!runRow) return c.json({ error: 'Run not found' }, 404);
  const items = all(`SELECT i.net, i.employee_id, e.name, e.bank_account, e.bkash_number
    FROM payroll_items i JOIN employees e ON e.id = i.employee_id WHERE i.run_id = ? AND i.company_id = ? ORDER BY e.name`, runId, cid);
  const headers = kind === 'bkash' ? ['Name', 'bKash Number', 'Amount (BDT)'] : ['Name', 'Bank Account', 'Amount (BDT)'];
  const rows = items.map((i) => [i.name, kind === 'bkash' ? (i.bkash_number || '') : (i.bank_account || ''), (i.net / 100).toFixed(2)]);
  audit(cid, c.get('user').sub, 'payroll.export', 'payroll_run', runId, { kind });
  return csvResponse(c, headers, rows, `salary-${kind}-${runRow.month}.csv`);
});

// Advances
payroll.get('/advances', (c) => {
  const cid = c.get('companyId');
  const emp = employeeForUser(c.get('user'));
  const admin = canApprove(c.get('user').role);
  return c.json(admin
    ? all('SELECT a.*, e.name AS employee_name FROM advance_salaries a JOIN employees e ON e.id = a.employee_id WHERE a.company_id = ? ORDER BY a.id DESC', cid)
    : all('SELECT * FROM advance_salaries WHERE company_id = ? AND employee_id = ? ORDER BY id DESC', cid, emp?.id || 0));
});

payroll.post('/advances', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const emp = employeeForUser(user);
  const b = await c.req.json().catch(() => ({}));
  const employeeId = emp ? emp.id : Number(b.employee_id);
  if (!employeeId || !b.amount) return c.json({ error: 'Amount is required' }, 400);
  const r = run('INSERT INTO advance_salaries (company_id, employee_id, amount_minor, reason, month, status, created_at) VALUES (?,?,?,?,?,?,?)',
    cid, employeeId, toMinor(b.amount), b.reason || null, b.month || dhakaMonth(), 'Pending', nowIso());
  audit(cid, user.sub, 'advance.request', 'advance_salary', r.id, { amount: b.amount });
  return c.json(get('SELECT * FROM advance_salaries WHERE id = ?', r.id));
});

// Loans
payroll.get('/loans', (c) => {
  const cid = c.get('companyId');
  const emp = employeeForUser(c.get('user'));
  const admin = canApprove(c.get('user').role);
  return c.json(admin
    ? all('SELECT l.*, e.name AS employee_name FROM employee_loans l JOIN employees e ON e.id = l.employee_id WHERE l.company_id = ? ORDER BY l.id DESC', cid)
    : all('SELECT * FROM employee_loans WHERE company_id = ? AND employee_id = ? ORDER BY id DESC', cid, emp?.id || 0));
});

payroll.post('/loans', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const emp = employeeForUser(user);
  const b = await c.req.json().catch(() => ({}));
  const employeeId = emp ? emp.id : Number(b.employee_id);
  if (!employeeId || !b.principal) return c.json({ error: 'Principal amount is required' }, 400);
  const principal = toMinor(b.principal);
  const installment = toMinor(b.installment || b.principal);
  const r = run('INSERT INTO employee_loans (company_id, employee_id, principal_minor, installment_minor, remaining_minor, reason, status, created_at) VALUES (?,?,?,?,?,?,?,?)',
    cid, employeeId, principal, installment, principal, b.reason || null, 'Pending', nowIso());
  audit(cid, user.sub, 'loan.request', 'employee_loan', r.id, { principal });
  return c.json(get('SELECT * FROM employee_loans WHERE id = ?', r.id));
});

// Bonuses
payroll.get('/bonuses', (c) => {
  const cid = c.get('companyId');
  const emp = employeeForUser(c.get('user'));
  const admin = canApprove(c.get('user').role);
  return c.json(admin
    ? all('SELECT b.*, e.name AS employee_name FROM bonuses b JOIN employees e ON e.id = b.employee_id WHERE b.company_id = ? ORDER BY b.id DESC LIMIT 300', cid)
    : all('SELECT * FROM bonuses WHERE company_id = ? AND employee_id = ? ORDER BY id DESC', cid, emp?.id || 0));
});

payroll.get('/bonuses/summary', (c) => {
  const cid = c.get('companyId');
  const month = c.req.query('month') || dhakaMonth();
  const budget = getSetting(cid, 'bonusBudget', { allocatedMinor: 0 });
  const allocated = Number(budget.allocatedMinor || 0);
  const spent = get("SELECT COALESCE(SUM(amount_minor),0) AS s FROM bonuses WHERE company_id = ? AND month = ? AND status = 'Approved'", cid, month).s;
  const pending = get("SELECT COALESCE(SUM(amount_minor),0) AS s FROM bonuses WHERE company_id = ? AND month = ? AND status = 'Pending'", cid, month).s;
  return c.json({ month, allocated_minor: allocated, spent_minor: spent, pending_minor: pending, remaining_minor: allocated - spent });
});

payroll.post('/bonuses', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json().catch(() => ({}));
  if (!b.employee_id) return c.json({ error: 'Employee is required' }, 400);
  const month = b.month || dhakaMonth();
  const emp = get('SELECT * FROM employees WHERE id = ? AND company_id = ? AND deleted_at IS NULL', Number(b.employee_id), cid);
  if (!emp) return c.json({ error: 'Employee not found' }, 404);
  const kind = b.kind === 'eid' ? 'eid' : 'regular';
  let calcType = 'fixed';
  let percent = null;
  let amountMinor;
  if (b.calc_type === 'percent') {
    calcType = 'percent';
    percent = Number(b.percent);
    if (!Number.isFinite(percent) || percent <= 0) return c.json({ error: 'Percent must be more than 0' }, 400);
    // Percent is always calculated on basic salary.
    amountMinor = Math.round(Number(emp.basic_salary_minor || 0) * percent / 100);
    if (amountMinor <= 0) return c.json({ error: 'Basic salary is 0, so percent bonus is 0' }, 400);
  } else {
    amountMinor = toMinor(b.amount);
    if (amountMinor <= 0) return c.json({ error: 'Amount is required' }, 400);
  }
  const r = run('INSERT INTO bonuses (company_id, employee_id, month, kind, calc_type, percent, amount_minor, reason, status, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    cid, emp.id, month, kind, calcType, percent, amountMinor, b.reason || null, 'Pending', user.sub, nowIso());
  audit(cid, user.sub, 'bonus.create', 'bonus', r.id, { employee_id: emp.id, amount_minor: amountMinor, month, kind, calcType, percent });
  return c.json(get('SELECT * FROM bonuses WHERE id = ?', r.id));
});

// Bulk bonus: same bonus for many employees at once (fixed amount or % of basic). Eid bonus is a separate kind.
payroll.post('/bonuses/bulk', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json().catch(() => ({}));
  const ids = Array.isArray(b.employee_ids) ? b.employee_ids.map(Number).filter(Boolean) : [];
  if (!ids.length) return c.json({ error: 'Select at least one employee' }, 400);
  const month = b.month || dhakaMonth();
  const kind = b.kind === 'eid' ? 'eid' : 'regular';
  const calcType = b.calc_type === 'percent' ? 'percent' : 'fixed';
  const percent = calcType === 'percent' ? Number(b.percent) : null;
  const fixedMinor = calcType === 'fixed' ? toMinor(b.amount) : 0;
  if (calcType === 'percent' && (!Number.isFinite(percent) || percent <= 0)) return c.json({ error: 'Percent must be more than 0' }, 400);
  if (calcType === 'fixed' && fixedMinor <= 0) return c.json({ error: 'Amount is required' }, 400);
  const now = nowIso();
  const created = [];
  const skipped = [];
  tx(() => {
    for (const id of ids) {
      const emp = get('SELECT * FROM employees WHERE id = ? AND company_id = ? AND deleted_at IS NULL', id, cid);
      if (!emp) { skipped.push({ employee_id: id, reason: 'Not found' }); continue; }
      const amountMinor = calcType === 'percent' ? Math.round(Number(emp.basic_salary_minor || 0) * percent / 100) : fixedMinor;
      if (amountMinor <= 0) { skipped.push({ employee_id: id, reason: 'Basic salary is 0' }); continue; }
      const r = run('INSERT INTO bonuses (company_id, employee_id, month, kind, calc_type, percent, amount_minor, reason, status, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        cid, id, month, kind, calcType, percent, amountMinor, b.reason || null, 'Pending', user.sub, now);
      created.push({ id: r.id, employee_id: id, amount_minor: amountMinor });
    }
    audit(cid, user.sub, 'bonus.bulk', 'bonus', null, { count: created.length, month, kind, calcType, percent, amount: b.amount });
  });
  return c.json({ ok: true, count: created.length, created, skipped });
});

// Employee self: my payslips
payroll.get('/payroll/mine', (c) => {
  const cid = c.get('companyId');
  const emp = employeeForUser(c.get('user'));
  if (!emp) return c.json([]);
  return c.json(all(`SELECT i.*, r.month, r.status AS run_status
    FROM payroll_items i JOIN payroll_runs r ON r.id = i.run_id
    WHERE i.company_id = ? AND i.employee_id = ? ORDER BY r.month DESC`, cid, emp.id));
});

export default payroll;

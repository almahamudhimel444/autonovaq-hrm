const BASE = 'http://127.0.0.1:4000/api/v1';

async function call(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

let pass = 0, fail = 0;
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS', name); } else { fail++; console.log('  FAIL', name, extra); }
}

const logins = {};
for (const [k, email, pw] of [['admin', 'admin@shunnohrm.com', 'admin123'], ['emp', 'employee@shunnohrm.com', 'emp123'], ['beta', 'beta@shunnohrm.com', 'beta123'], ['super', 'superadmin@shunnohrm.com', 'super123']]) {
  const r = await call('/auth/login', { method: 'POST', body: { email, password: pw } });
  logins[k] = r.data.token;
  ok('login ' + k, r.status === 200 && !!r.data.token);
}

const A = logins.admin, E = logins.emp, B = logins.beta, S = logins.super;

const dash = await call('/dashboard', { token: A });
ok('dashboard', dash.status === 200 && dash.data.employees.total >= 8, JSON.stringify(dash.data).slice(0, 200));

const emps = await call('/employees', { token: A });
ok('employees list', emps.status === 200 && emps.data.length >= 8);
ok('tenant isolation employees', (await call('/employees', { token: B })).data.every((e) => e.company_id !== emps.data[0].company_id));

const betaEmps = await call('/employees', { token: B });
ok('beta has own employees only', betaEmps.data.length === 1 && betaEmps.data[0].code === 'BET-0001');
// beta cannot read a Shunno HRM employee
const crossRead = await call('/employees/' + emps.data[0].id, { token: B });
ok('cross-tenant read blocked', crossRead.status === 404, String(crossRead.status));

const created = await call('/employees', { method: 'POST', token: A, body: { name: 'Test Person', email: 'testperson@example.com', phone: '01700001111', basic_salary: 30000, house_rent: 12000, medical: 2000, transport: 1500 } });
ok('create employee', created.status === 200 && created.data.code, JSON.stringify(created.data).slice(0, 150));

const cf = await call('/custom-fields', { method: 'POST', token: A, body: { label: 'Blood Group', type: 'text' } });
ok('custom field', cf.status === 200);

// Attendance check in as employee
const ci = await call('/attendance/check-in', { method: 'POST', token: E, body: { method: 'gps', lat: 23.81, lng: 90.41 } });
ok('employee check-in (or already present)', ci.status === 200 || ci.status === 409, JSON.stringify(ci.data).slice(0, 120));
const cin = await call('/attendance/check-in', { method: 'POST', token: E, body: { method: 'gps' } });
ok('duplicate check-in rejected', cin.status === 409, String(cin.status));

// Leave apply as employee, approve as admin
const types = await call('/leave/types', { token: E });
const casual = types.data.find((x) => x.name === 'Casual Leave');
const apply = await call('/leave/apply', { method: 'POST', token: E, body: { leave_type_id: casual.id, from_date: '2026-12-28', to_date: '2026-12-29', reason: 'Smoke test' } });
ok('leave apply', apply.status === 200 && apply.data.status === 'Pending', JSON.stringify(apply.data));
const appr = await call('/approvals', { token: A });
ok('approvals inbox has leave', appr.status === 200 && appr.data.some((r) => r.type === 'leave' && r.id === apply.data.id));
const dec = await call('/approvals/decide', { method: 'POST', token: A, body: { type: 'leave', id: apply.data.id, decision: 'Approved', note: 'ok' } });
ok('leave approve', dec.status === 200 && dec.data.ok, JSON.stringify(dec.data));
// self-approve forbidden
const selfReq = await call('/advances', { method: 'POST', token: E, body: { amount: 5000, reason: 'self test' } });
ok('advance request', selfReq.status === 200);
ok('self approve forbidden', (await call('/approvals/decide', { method: 'POST', token: E, body: { type: 'advance', id: selfReq.data.id, decision: 'Approved' } })).status === 403);

// Daily report + self-rating forbidden
const dr = await call('/daily-reports', { method: 'POST', token: E, body: { content: 'Smoke test work', hours: 8 } });
ok('daily report submit', dr.status === 200);
const selfRate = await call('/daily-reports/' + dr.data.id + '/rate', { method: 'POST', token: E, body: { stars: 5 } });
ok('self rating forbidden', selfRate.status === 403, String(selfRate.status));
const adminRate = await call('/daily-reports/' + dr.data.id + '/rate', { method: 'POST', token: A, body: { stars: 5 } });
ok('admin rating', adminRate.status === 200);
const board = await call('/daily-reports/leaderboard', { token: A });
ok('leaderboard', board.status === 200 && board.data.rows.length > 0);

// Payroll run
const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date()).slice(0, 7);
const run = await call('/payroll/runs', { method: 'POST', token: A, body: { month } });
ok('payroll run create', run.status === 200 && run.data.status === 'Draft', JSON.stringify(run.data).slice(0, 150));
const runDetail = await call('/payroll/runs/' + run.data.id, { token: A });
ok('payroll items generated', runDetail.data.items.length >= 8);
const item = runDetail.data.items[0];
ok('payroll item has net', typeof item.net === 'number' && item.gross > 0, JSON.stringify(item).slice(0, 200));
const proc = await call('/payroll/runs/' + run.data.id + '/process', { method: 'POST', token: A, body: {} });
ok('payroll process', proc.status === 200 && proc.data.status === 'Processed');
const pay = await call('/payroll/runs/' + run.data.id + '/pay', { method: 'POST', token: A, body: {} });
ok('payroll mark paid', pay.status === 200 && pay.data.status === 'Paid');
const slip = await call('/payroll/items/' + item.id, { token: A });
ok('payslip', slip.status === 200 && !!slip.data.item);
const csvRes = await fetch(BASE + '/payroll/export?runId=' + run.data.id + '&kind=bkash', { headers: { Authorization: `Bearer ${A}` } });
const csvText = await csvRes.text();
ok('bkash export csv', csvRes.status === 200 && csvText.includes('bKash'), String(csvRes.status));

// Reports
const rep = await call('/reports/run', { method: 'POST', token: A, body: { type: 'employee', columns: ['code', 'name'], filters: { status: 'Active' } } });
ok('report run', rep.status === 200 && rep.data.rows.length > 0);
const repPay = await call('/reports/run', { method: 'POST', token: B, body: { type: 'payroll' } });
ok('payroll report for beta allowed (admin)', repPay.status === 200);

// Superadmin
const stats = await call('/platform/stats', { token: S });
ok('superadmin stats', stats.status === 200 && stats.data.companies >= 2);
ok('superadmin blocked for admin', (await call('/platform/stats', { token: A })).status === 403);

// eNPS anonymous
const enps = await call('/enps/respond', { method: 'POST', token: E, body: { score: 9 } });
ok('enps submit', enps.status === 200);
const enpsRes = await call('/enps/result', { token: A });
ok('enps result', enpsRes.status === 200 && enpsRes.data.response_count >= 1);

// Notices, tickets, assets
ok('notices list', (await call('/notices', { token: E })).status === 200);
const tk = await call('/tickets', { method: 'POST', token: E, body: { category: 'Salary', subject: 'Test', body: 'Hello' } });
ok('ticket create', tk.status === 200);
ok('ticket reply', (await call('/tickets/' + tk.data.id + '/replies', { method: 'POST', token: A, body: { body: 'Reply' } })).status === 200);
ok('assets list', (await call('/assets', { token: A })).data.length >= 2);
ok('recognition give', (await call('/recognitions', { method: 'POST', token: A, body: { from_employee_id: emps.data[0].id, to_employee_id: emps.data[1].id, points: 10, reason: 'test' } })).status === 200);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

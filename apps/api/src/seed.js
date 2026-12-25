import { all, get, run } from './db.js';
import { nowIso, dhakaDate, toMinor, setSetting, workingDays } from './util.js';
import { hashPassword } from './auth.js';
import { provisionCompany } from './routes/auth.js';

// Deterministic pseudo-random generator so the demo data is stable between runs.
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261225);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const rint = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pad = (n, w = 2) => String(n).padStart(w, '0');

function addDaysStr(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function monthShift(month, delta) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}
function ensurePlans() {
  const plans = [
    ['starter', 'Starter', 'স্টার্টার', 290000, 25, ['employees', 'attendance', 'leave', 'reports']],
    ['growth', 'Growth', 'গ্রোথ', 790000, 100, ['employees', 'attendance', 'leave', 'payroll', 'recruitment', 'performance', 'reports']],
    ['enterprise', 'Enterprise', 'এন্টারপ্রাইজ', 1990000, 1000, ['all']],
  ];
  for (const [code, en, bn, price, max, features] of plans) {
    if (!get('SELECT id FROM plans WHERE code = ?', code)) {
      run('INSERT INTO plans (code, name_en, name_bn, price_minor, max_employees, features_json) VALUES (?,?,?,?,?,?)',
        code, en, bn, price, max, JSON.stringify(features));
    }
  }
}

function addEmployee(cid, data) {
  const r = run(`INSERT INTO employees (company_id, code, name, email, phone, address, emergency_contact,
      department_id, designation_id, branch_id, shift_id, joining_date, date_of_birth, employment_type, status,
      basic_salary_minor, house_rent_minor, medical_minor, transport_minor, other_allowance_minor, bank_account, bkash_number,
      blood_group, emergency_name, emergency_relation, permanent, expense_auto_approve, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    cid, data.code, data.name, data.email || null, data.phone || null, data.address || 'Dhaka', data.emergency || '01700000000',
    data.department_id ?? null, data.designation_id ?? null, data.branch_id ?? null, data.shift_id ?? null,
    data.joining_date, data.dob || null, 'full_time', data.status || 'Active',
    toMinor(data.basic || 0), toMinor(data.house || 0), toMinor(data.medical || 0), toMinor(data.transport || 0), 0,
    data.bank || `AC-${data.code}`, data.bkash || `017${String(rint(10000000, 99999999))}`,
    data.blood_group || null, data.emergency_name || null, data.emergency_relation || null,
    data.permanent === undefined ? 1 : (data.permanent ? 1 : 0), data.expense_auto_approve ? 1 : 0, nowIso());
  return r.id;
}

function addUser(cid, name, email, password, role, employeeId) {
  const u = run('INSERT INTO users (company_id, name, email, password_hash, role, status, employee_id, created_at) VALUES (?,?,?,?,?,?,?,?)',
    cid, name, email, hashPassword(password), role, 'active', employeeId || null, nowIso());
  if (employeeId) run('UPDATE employees SET user_id = ? WHERE id = ?', u.id, employeeId);
  return u.id;
}

// ---------------------------------------------------------------------------
// Real employee list (Management + Executive + Developer)
// ---------------------------------------------------------------------------
const MGMT = [
  { name: 'Saikat Mostofa', desig: 'Chief Executive Officer', email: 'saikat', role: 'ceo', pass: 'ceo123', basic: 250000, house: 100000, medical: 15000, transport: 10000 },
  { name: 'Shahadat Hossain', desig: 'Chief Technology Officer', email: 'shahadat', role: 'company_admin', pass: 'admin123', basic: 180000, house: 72000, medical: 12000, transport: 8000 },
  { name: 'Md. Rokknuzzaman', desig: 'Chief Marketing Officer', email: 'rokknuzzaman', role: 'company_admin', pass: 'admin123', basic: 170000, house: 68000, medical: 12000, transport: 8000 },
];
const EXEC = [
  ['Md. Rasel', 'Executive', 'rasel'],
  ['Parvez Joy', 'Executive', 'parvez.joy'],
  ['Mst. Taposy Chowdhury', 'Executive', 'taposy'],
  ['Mst. Mohua Akter', 'Executive', 'mohua'],
  ['Md. Sohag Mia', 'Executive', 'sohag'],
  ['Md. Sunam', 'Executive', 'sunam'],
  ['MD. Saklain Mustak', 'Software Support Engineer', 'saklain'],
  ['Ibnul Zarrah', 'NOC Support Engineer', 'ibnul'],
  ['Muhammad Abu Hasan', 'Jr. Executive', 'abu.hasan'],
  ['Sohel Rana', 'Jr. Executive', 'sohel'],
  ['Sabina Yesmin Mitu', 'Jr. Executive', 'sabina'],
  ['Fabiha Islam Shila', 'Jr. Executive', 'fabiha'],
  ['Mst. Mouri Khatun', 'Jr. Executive', 'mouri'],
  ['Rashidul Islam', 'Jr. Executive', 'rashidul'],
];
const DEV = [
  ['Md. Alfaz Bin Rumon', 'Software Engineer', 'alfaz'],
  ['Md. Rezaul Karim', 'Software Engineer', 'rezaul'],
  ['Md.Jubaeair Hossen Seyam', 'Software Engineer', 'jubaeair'],
  ['Rabiyul Islam', 'Software Engineer', 'rabiyul'],
  ['Md. Rasel Mahmud', 'Software Engineer', 'rasel.mahmud'],
  ['Mohammad Maruf Bellah', 'Jr. Software Engineer', 'maruf'],
  ['Shahariar Azom', 'Jr. Software Engineer', 'shahariar'],
  ['Mominul Islam Anik', 'Jr. Software Engineer', 'mominul'],
  ['SM Thafujul Islam', 'Jr. Software Engineer', 'thafujul'],
  ['Md Rafiul khondocar Redoi', 'Jr. Software Quality Assurance', 'rafiul'],
];
const SALARY = {
  'Executive': [40000, 16000, 3000, 2500],
  'Jr. Executive': [30000, 12000, 2500, 2000],
  'Software Support Engineer': [45000, 18000, 3500, 2500],
  'NOC Support Engineer': [45000, 18000, 3500, 2500],
  'Software Engineer': [70000, 28000, 5000, 3500],
  'Jr. Software Engineer': [45000, 18000, 3500, 2500],
  'Jr. Software Quality Assurance': [40000, 16000, 3000, 2500],
};
const BLOOD = ['A+', 'B+', 'O+', 'AB+', 'A-', 'B-', 'O-', 'AB-'];
const RELATIONS = ['Father', 'Mother', 'Spouse', 'Brother', 'Sister', 'Uncle'];
const EMERGENCY_NAMES = ['Abdul Karim', 'Rahima Begum', 'Jashim Uddin', 'Salma Akter', 'Mizanur Rahman', 'Shirin Sultana', 'Kamal Hossain', 'Nasima Khatun'];
const ADDRESSES = ['Mirpur, Dhaka', 'Uttara, Dhaka', 'Dhanmondi, Dhaka', 'Mohakhali, Dhaka', 'Banani, Dhaka', 'Bashundhara, Dhaka', 'Agrabad, Chattogram', 'Halishahar, Chattogram', 'Sylhet Sadar, Sylhet', 'Jatrabari, Dhaka'];
const DESIG_ORDER = [
  'Chief Executive Officer', 'Chief Technology Officer', 'Chief Marketing Officer',
  'Executive', 'Jr. Executive', 'Software Support Engineer', 'NOC Support Engineer',
  'Software Engineer', 'Jr. Software Engineer', 'Jr. Software Quality Assurance', 'Software Quality Assurance',
];

function seed() {
  if (get('SELECT id FROM users WHERE email = ?', 'saikat@autonovaq.com')) {
    console.log('Seed already present.');
    return;
  }
  ensurePlans();

  // Superadmin
  run("INSERT INTO users (company_id, name, email, password_hash, role, status, created_at) VALUES (NULL,?,?,?,?,?,?)",
    'Shunno Super Admin', 'superadmin@autonovaq.com', hashPassword('super123'), 'superadmin', 'active', nowIso());

  // Company 1
  const cid = provisionCompany('Shunno Ltd', 'saikat@autonovaq.com', '0222334455');
  run('UPDATE companies SET plan_id = (SELECT id FROM plans WHERE code = ?) WHERE id = ?', 'growth', cid);
  setSetting(cid, 'companyProfile', {
    name: 'Shunno Ltd', email: 'hr@autonovaq.com', phone: '0222334455', address: 'Gulshan-2, Dhaka 1212, Bangladesh',
  });

  // Clean default departments / designations, then add the real org setup.
  run('DELETE FROM departments WHERE company_id = ?', cid);
  run('DELETE FROM designations WHERE company_id = ?', cid);
  for (const d of ['Management', 'Executive', 'Developer']) run('INSERT INTO departments (company_id, name) VALUES (?,?)', cid, d);
  for (const d of DESIG_ORDER) run('INSERT INTO designations (company_id, name) VALUES (?,?)', cid, d);
  const headOffice = get('SELECT id FROM branches WHERE company_id = ? ORDER BY id LIMIT 1', cid).id;
  run('INSERT INTO branches (company_id, name, address, lat, lng, geofence_radius_m) VALUES (?,?,?,?,?,?)',
    cid, 'Chattogram Branch', 'Agrabad, Chattogram', 22.3268, 91.8025, 250);
  const ctgBranch = get("SELECT id FROM branches WHERE company_id = ? AND name = 'Chattogram Branch'", cid).id;
  const shiftId = get('SELECT id FROM shifts WHERE company_id = ? ORDER BY id LIMIT 1', cid).id;

  const depts = all('SELECT id, name FROM departments WHERE company_id = ?', cid);
  const desigs = all('SELECT id, name FROM designations WHERE company_id = ?', cid);
  const dId = (name) => depts.find((x) => x.name === name)?.id;
  const gId = (name) => desigs.find((x) => x.name === name)?.id;

  const today = dhakaDate();
  const year = today.slice(0, 4);
  const month = today.slice(0, 7);
  const mm = today.slice(5, 7);
  const dayNow = Number(today.slice(8, 10));
  const prevMonth = monthShift(month, -1);
  const prev2Month = monthShift(month, -2);
  const ym = `${year}-${mm}`;

  const holidays = new Set(all('SELECT date FROM holidays WHERE company_id = ?', cid).map((h) => h.date));

  // Build the 27 employee records
  const empSeed = [];
  const mgmtEmails = new Set(['saikat', 'shahadat', 'rokknuzzaman']);
  let idx = 0;
  for (const m of MGMT) {
    empSeed.push({
      name: m.name, desig: m.desig, dept: 'Management', slug: m.email, role: m.role, pass: m.pass,
      basic: m.basic, house: m.house, medical: m.medical, transport: m.transport,
      permanent: 1, autoApprove: 1, branch: headOffice,
    });
  }
  for (const [name, desig, slug] of EXEC) {
    const [basic, house, medical, transport] = SALARY[desig];
    empSeed.push({
      name, desig, dept: 'Executive', slug, role: 'employee', pass: 'emp123', basic, house, medical, transport,
      permanent: 1, autoApprove: slug === 'rasel' ? 1 : 0,
      branch: ['saklain', 'ibnul', 'sohel'].includes(slug) ? ctgBranch : headOffice,
    });
  }
  for (const [name, desig, slug] of DEV) {
    const [basic, house, medical, transport] = SALARY[desig];
    empSeed.push({
      name, desig, dept: 'Developer', slug, role: 'employee', pass: 'emp123', basic, house, medical, transport,
      permanent: 1, autoApprove: 0,
      branch: ['mominul', 'thafujul'].includes(slug) ? ctgBranch : headOffice,
    });
  }

  // December birthdays / anniversaries so the celebrations section has data
  const decBirthdayIdx = [4, 11, 23];
  const decJoiningIdx = [7, 19, 25];
  const nonPermanent = new Set(['mouri', 'maruf']); // on probation

  const emps = [];
  idx = 0;
  for (const e of empSeed) {
    idx++;
    const code = `EMP-${pad(idx, 4)}`;
    let joining;
    if (decJoiningIdx.includes(idx - 1)) {
      joining = `${rint(Number(year) - 3, Number(year) - 1)}-${mm}-${pad(rint(1, 20))}`;
    } else {
      const y = rint(Number(year) - 4, Number(year));
      const mo = rint(1, 12);
      const dy = rint(1, 28);
      joining = `${y}-${pad(mo)}-${pad(dy)}`;
      if (joining > today || y === Number(year) && joining.slice(5, 7) === mm && dy > dayNow) joining = `${y - 1}-${pad(mo)}-${pad(dy)}`;
    }
    let dob;
    if (decBirthdayIdx.includes(idx - 1)) {
      dob = `${rint(1990, 2000)}-${mm}-${pad(rint(1, 25))}`;
    } else {
      dob = `${rint(1988, 2001)}-${pad(rint(1, 12))}-${pad(rint(1, 28))}`;
    }
    const permanent = nonPermanent.has(e.slug) ? 0 : 1;
    const id = addEmployee(cid, {
      code, name: e.name, email: `${e.slug}@autonovaq.com`, phone: `017${String(10000000 + idx * 111111).slice(0, 8)}`,
      address: pick(ADDRESSES), emergency: `018${String(20000000 + idx * 123456).slice(0, 8)}`,
      department_id: dId(e.dept), designation_id: gId(e.desig), branch_id: e.branch, shift_id: shiftId,
      joining_date: joining, dob, basic: e.basic, house: e.house, medical: e.medical, transport: e.transport,
      bank: `DBBL-1002${pad(idx, 6)}`, bkash: `019${String(30000000 + idx * 234567).slice(0, 8)}`,
      blood_group: pick(BLOOD), emergency_name: pick(EMERGENCY_NAMES), emergency_relation: pick(RELATIONS),
      permanent, expense_auto_approve: e.autoApprove,
    });
    const userId = addUser(cid, e.name, `${e.slug}@autonovaq.com`, e.pass, e.role, id);
    emps.push({
      id, userId, code, name: e.name, email: `${e.slug}@autonovaq.com`, slug: e.slug, role: e.role,
      deptId: dId(e.dept), desigId: gId(e.desig), dept: e.dept, desig: e.desig, branchId: e.branch,
      joining, dob, basicMinor: toMinor(e.basic), houseMinor: toMinor(e.house), medicalMinor: toMinor(e.medical),
      transportMinor: toMinor(e.transport), permanent,
    });
  }
  const bySlug = (slug) => emps.find((e) => e.slug === slug);
  const ceo = emps[0];
  const ceoUserId = ceo.userId;

  // Career history for a few employees (promotion / transfer records)
  const hist = [
    [bySlug('saklain'), 'promotion', 'Executive', 'Software Support Engineer', 'Executive', 'Executive', 'Promoted for strong technical support performance.'],
    [bySlug('ibnul'), 'transfer', 'NOC Support Engineer', 'NOC Support Engineer', 'Executive', 'Executive', 'Transferred to Chattogram Branch operations.'],
    [bySlug('maruf'), 'joining', 'Jr. Software Engineer', 'Jr. Software Engineer', 'Developer', 'Developer', 'Joined as Jr. Software Engineer (probation).'],
    [bySlug('rasel.mahmud'), 'promotion', 'Jr. Software Engineer', 'Software Engineer', 'Developer', 'Developer', 'Promoted to Software Engineer.'],
    [bySlug('mouri'), 'joining', 'Jr. Executive', 'Jr. Executive', 'Executive', 'Executive', 'Joined as Jr. Executive (probation).'],
  ];
  for (const [e, kind, fromDes, toDes, fromDept, toDept, note] of hist) {
    if (!e) continue;
    run(`INSERT INTO employee_history (company_id, employee_id, kind, from_designation, to_designation, from_department, to_department, note, effective_date, created_by, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`, cid, e.id, kind, fromDes, toDes, fromDept, toDept, note, e.joining, ceoUserId, nowIso());
  }

  // -------------------------------------------------------------------------
  // Attendance for the last 45 days (weekdays only, no holidays)
  // -------------------------------------------------------------------------
  const latePattern = new Set(['rasel', 'rasel.mahmud', 'saklain', 'sohel', 'jubaeair']);
  for (let i = 45; i >= 0; i--) {
    const iso = addDaysStr(today, -i);
    const dow = new Date(iso + 'T00:00:00Z').getUTCDay();
    // Weekly off (Friday) is skipped for past days, but today's attendance is still seeded.
    if ((dow === 5 && i !== 0) || holidays.has(iso)) continue;
    for (const e of emps) {
      if (e.joining > iso) continue;
      let status = 'Present';
      const roll = rnd();
      if (i === 0) {
        // Today: most people are in, some WFH / absent, a few not marked yet
        if (roll < 0.76) status = 'Present';
        else if (roll < 0.83) status = 'WFH';
        else if (roll < 0.88) status = 'Absent';
        else continue;
      } else if (roll < 0.85) status = 'Present';
      else if (roll < 0.91) status = 'WFH';
      else status = 'Absent';
      if (status === 'Absent') {
        run('INSERT INTO attendance (company_id, employee_id, date, status, method, created_at) VALUES (?,?,?,?,?,?)',
          cid, e.id, iso, 'Absent', 'system', nowIso());
        continue;
      }
      const late = status === 'Present' && (latePattern.has(e.slug) ? rnd() < 0.22 : rnd() < 0.06) ? rint(12, 38) : 0;
      const inMin = 5 + late;
      const checkIn = `${iso}T${pad(3 + Math.floor(inMin / 60))}:${pad(inMin % 60)}:00.000Z`;
      const checkOut = status === 'Present' ? `${iso}T12:${pad(rint(0, 20))}:00.000Z` : null;
      run(`INSERT INTO attendance (company_id, employee_id, date, check_in, check_out, status, method, late_minutes, wfh, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?)`,
        cid, e.id, iso, checkIn, checkOut, status, status === 'WFH' ? 'wfh' : 'gps', late, status === 'WFH' ? 1 : 0, nowIso());
    }
  }

  // -------------------------------------------------------------------------
  // Leave types, balances, requests (approved / pending / rejected)
  // -------------------------------------------------------------------------
  const ltRows = all('SELECT * FROM leave_types WHERE company_id = ? ORDER BY id', cid);
  const ltId = (name) => ltRows.find((x) => x.name === name)?.id;
  for (const e of emps) {
    for (const lt of ltRows) {
      if (Number(lt.annual_quota) > 0) {
        run('INSERT OR IGNORE INTO leave_balances (company_id, employee_id, leave_type_id, year, allocated, used) VALUES (?,?,?,?,?,0)',
          cid, e.id, lt.id, Number(year), lt.annual_quota);
      }
    }
  }
  const leaveRows = [];
  function addLeave(emp, typeName, from, to, payType, reason, status, note) {
    if (from > today && status === 'Approved') return;
    const days = Math.max(1, workingDays(cid, from, to, [5]));
    const r = run(`INSERT INTO leave_requests (company_id, employee_id, leave_type_id, from_date, to_date, days, pay_type, reason, status, decided_by, decided_at, decision_note, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      cid, emp.id, ltId(typeName), from, to, days, payType, reason, status,
      status === 'Pending' ? null : ceoUserId, status === 'Pending' ? null : nowIso(),
      status === 'Pending' ? null : (note || `Reviewed by ${ceo.name}`), nowIso());
    leaveRows.push({ ...r, emp, from, to, payType, days });
    if (status === 'Approved') {
      if (payType === 'paid' && Number(get('SELECT annual_quota FROM leave_types WHERE id = ?', ltId(typeName))?.annual_quota || 0) > 0) {
        run('UPDATE leave_balances SET used = used + ? WHERE company_id = ? AND employee_id = ? AND leave_type_id = ? AND year = ?',
          days, cid, emp.id, ltId(typeName), Number(from.slice(0, 4)));
      }
      // Write leave days into attendance
      for (let d = from; d <= to; d = addDaysStr(d, 1)) {
        const dow = new Date(d + 'T00:00:00Z').getUTCDay();
        if (dow === 5 || holidays.has(d) || d > today) continue;
        run(`INSERT INTO attendance (company_id, employee_id, date, status, method, note, created_at) VALUES (?,?,?,?,?,?,?)
             ON CONFLICT(employee_id, date) DO UPDATE SET status = 'Leave', method = 'leave', check_in = NULL, check_out = NULL, note = excluded.note`,
          cid, emp.id, d, 'Leave', 'leave', `${typeName} (${payType})`, nowIso());
      }
    }
  }
  const unpaidFrom = dayNow >= 15 ? `${month}-08` : `${prevMonth}-10`;
  const unpaidTo = dayNow >= 15 ? `${month}-12` : `${prevMonth}-14`;
  addLeave(bySlug('sabina'), 'Unpaid Leave', unpaidFrom, unpaidTo, 'unpaid', 'Family emergency at village home', 'Approved');
  addLeave(bySlug('mohua'), 'Casual Leave', addDaysStr(today, -3), addDaysStr(today, -3), 'paid', 'Personal work', 'Approved');
  addLeave(bySlug('rezaul'), 'Sick Leave', addDaysStr(today, -9), addDaysStr(today, -8), 'paid', 'Fever and cold', 'Approved');
  addLeave(bySlug('sohel'), 'Annual Leave', `${prevMonth}-18`, `${prevMonth}-20`, 'paid', 'Family trip', 'Approved');
  addLeave(bySlug('taposy'), 'Casual Leave', `${prev2Month}-12`, `${prev2Month}-12`, 'paid', 'Bank work', 'Approved');
  addLeave(bySlug('maruf'), 'Sick Leave', `${prevMonth}-04`, `${prevMonth}-04`, 'paid', 'Medical checkup', 'Approved');
  addLeave(bySlug('abu.hasan'), 'Annual Leave', `${prev2Month}-22`, `${prev2Month}-24`, 'paid', 'Eid holiday with family', 'Approved');
  addLeave(bySlug('jubaeair'), 'Casual Leave', addDaysStr(today, -15), addDaysStr(today, -15), 'paid', 'Personal errand', 'Rejected', 'Team release week, please choose another date');
  // Pending requests (shown in the approval inbox)
  addLeave(bySlug('rasel'), 'Casual Leave', addDaysStr(today, 3), addDaysStr(today, 3), 'paid', 'Family program', 'Pending');
  addLeave(bySlug('fabiha'), 'Sick Leave', addDaysStr(today, 1), addDaysStr(today, 2), 'paid', 'Doctor advised rest', 'Pending');
  addLeave(bySlug('shahariar'), 'Annual Leave', addDaysStr(today, 7), addDaysStr(today, 9), 'paid', 'Travel to hometown', 'Pending');
  addLeave(bySlug('mouri'), 'Unpaid Leave', addDaysStr(today, 5), addDaysStr(today, 5), 'unpaid', 'University exam preparation', 'Pending');
  addLeave(bySlug('sunam'), 'Casual Leave', addDaysStr(today, 2), addDaysStr(today, 2), 'paid', 'Family event', 'Pending');

  // Attendance corrections (2 pending)
  run(`INSERT INTO attendance_corrections (company_id, employee_id, date, requested_check_in, requested_check_out, reason, status, created_at)
       VALUES (?,?,?,?,?,?,?,?)`, cid, bySlug('rafiul').id, addDaysStr(today, -2), '09:00', '18:00', 'Forgot to check out after release testing', 'Pending', nowIso());
  run(`INSERT INTO attendance_corrections (company_id, employee_id, date, requested_check_in, requested_check_out, reason, status, created_at)
       VALUES (?,?,?,?,?,?,?,?)`, cid, bySlug('mohua').id, addDaysStr(today, -4), '09:10', '18:05', 'Client visit in the morning', 'Pending', nowIso());

  // -------------------------------------------------------------------------
  // Payroll: previous month paid, current month draft
  // -------------------------------------------------------------------------
  function seedPayroll(monthStr, status) {
    const created = nowIso();
    const r = run('INSERT INTO payroll_runs (company_id, month, status, note, created_by, created_at, processed_at) VALUES (?,?,?,?,?,?,?)',
      cid, monthStr, status, status === 'Paid' ? 'Monthly salary' : 'Current month draft', ceoUserId, created,
      status === 'Paid' ? created : null);
    for (const e of emps) {
      const overtime = status === 'Paid' && ['alfaz', 'rezaul', 'jubaeair', 'saklain'].includes(e.slug) ? toMinor(rint(6, 16) * 500) : 0;
      const gross = e.basicMinor + e.houseMinor + e.medicalMinor + e.transportMinor + overtime;
      const net = gross;
      run(`INSERT INTO payroll_items (company_id, run_id, employee_id, basic, house_rent, medical, transport, other_allowance,
            overtime, festival_bonus, monthly_bonus, gross, absent_deduction, advance_deduction, loan_deduction, tax, pf_employee,
            other_deduction, net, paid_at, details_json)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        cid, r.id, e.id, e.basicMinor, e.houseMinor, e.medicalMinor, e.transportMinor, 0,
        overtime, 0, 0, gross, 0, 0, 0, 0, 0, 0, net, status === 'Paid' ? created : null,
        JSON.stringify({ absentDays: 0, lateDays: 0, lateDeduction: 0, unpaidLeaveDays: 0, unpaidLeaveDeduction: 0, dailyRate: Math.round((e.basicMinor + e.houseMinor + e.medicalMinor + e.transportMinor) / 30) }));
    }
    return r.id;
  }
  seedPayroll(prevMonth, 'Paid');
  seedPayroll(month, 'Draft');

  // -------------------------------------------------------------------------
  // Bonuses (Eid + monthly, fixed + percent)
  // -------------------------------------------------------------------------
  setSetting(cid, 'bonusBudget', { allocatedMinor: 30000000 });
  function addBonus(emp, amountMinor, kind, calcType, percent, reason, status) {
    const r = run(`INSERT INTO bonuses (company_id, employee_id, month, kind, calc_type, percent, amount_minor, reason, status, created_by, approved_by, approved_at, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      cid, emp.id, month, kind, calcType, percent, amountMinor, reason, status, ceoUserId,
      status === 'Approved' ? ceoUserId : null, status === 'Approved' ? nowIso() : null, nowIso());
    return r.id;
  }
  for (const slug of ['saikat', 'shahadat', 'rokknuzzaman', 'rasel', 'parvez.joy']) {
    const e = bySlug(slug);
    addBonus(e, Math.round(e.basicMinor * 0.1), 'eid', 'percent', 10, 'Eid-ul-Adha bonus (10% of basic)', 'Approved');
  }
  addBonus(bySlug('alfaz'), toMinor(5000), 'regular', 'fixed', null, 'Best performer of the month', 'Approved');
  addBonus(bySlug('taposy'), toMinor(3000), 'regular', 'fixed', null, 'Outstanding client handling', 'Approved');
  addBonus(bySlug('rasel.mahmud'), toMinor(4000), 'regular', 'fixed', null, 'Critical release delivery', 'Approved');
  addBonus(bySlug('saklain'), toMinor(2000), 'regular', 'fixed', null, 'Support appreciation', 'Pending');
  addBonus(bySlug('maruf'), toMinor(1500), 'regular', 'fixed', null, 'Monthly performance bonus', 'Pending');
  addBonus(bySlug('sabina'), toMinor(1500), 'regular', 'fixed', null, 'Monthly performance bonus', 'Pending');

  // -------------------------------------------------------------------------
  // Expenses (owner expenses are auto-approved)
  // -------------------------------------------------------------------------
  const expenseCats = ['Office Supplies', 'Travel', 'Food', 'Internet Bill', 'Marketing', 'Software Subscription', 'Furniture', 'Client Entertainment'];
  const expenseDescs = ['Printer paper and stationery', 'Client visit transport', 'Team lunch', 'Monthly broadband bill', 'Facebook ad campaign', 'Design tool subscription', 'Office chairs', 'Client meeting refreshments', 'Server hosting bill', 'Courier charges'];
  const monthDays = dayNow;
  function addExpense(emp, dayList, status, note) {
    const day = pick(dayList);
    const date = `${month}-${pad(day)}`;
    const amt = toMinor(rint(4, 120) * 100);
    run(`INSERT INTO expense_requests (company_id, employee_id, category, amount_minor, expense_date, description, status, decided_by, decided_at, decision_note, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      cid, emp.id, pick(expenseCats), amt, date, pick(expenseDescs), status,
      status === 'Pending' ? null : ceoUserId, status === 'Pending' ? null : nowIso(),
      status === 'Pending' ? null : (note || 'Approved by management'), nowIso());
  }
  const pastDays = []; for (let d = 1; d <= Math.max(1, monthDays - 1); d++) pastDays.push(d);
  // Owner / partner expenses (auto-approved)
  for (const slug of ['saikat', 'shahadat', 'rokknuzzaman']) {
    addExpense(bySlug(slug), pastDays, 'Approved', 'Auto-approved (owner/partner)');
    addExpense(bySlug(slug), [monthDays], 'Approved', 'Auto-approved (owner/partner)');
  }
  // Owner-permitted employee (auto-approved)
  addExpense(bySlug('rasel'), [monthDays], 'Approved', 'Auto-approved (pre-approved by owner)');
  addExpense(bySlug('rasel'), pastDays, 'Approved', 'Auto-approved (pre-approved by owner)');
  // Approved employee expenses
  for (const slug of ['taposy', 'sohel', 'rezaul', 'saklain', 'mohua', 'rasel.mahmud', 'maruf', 'sabina']) {
    addExpense(bySlug(slug), pastDays, 'Approved');
  }
  // Pending employee expenses (for approvals inbox)
  for (const slug of ['parvez.joy', 'sunam', 'rafiul', 'abu.hasan']) addExpense(bySlug(slug), [monthDays], 'Pending');
  // Previous month approved expenses (for history)
  for (const slug of ['rasel', 'sohel', 'rezaul', 'taposy', 'saklain', 'mohua']) {
    const day = rint(2, 26);
    const amt = toMinor(rint(5, 90) * 100);
    run(`INSERT INTO expense_requests (company_id, employee_id, category, amount_minor, expense_date, description, status, decided_by, decided_at, decision_note, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`, cid, bySlug(slug).id, pick(expenseCats), amt, `${prevMonth}-${pad(day)}`, pick(expenseDescs),
      'Approved', ceoUserId, nowIso(), 'Approved by management', nowIso());
  }

  // -------------------------------------------------------------------------
  // Advances & loans
  // -------------------------------------------------------------------------
  run('INSERT INTO advance_salaries (company_id, employee_id, amount_minor, reason, month, status, decided_by, decided_at, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    cid, bySlug('sohel').id, toMinor(5000), 'House rent advance', month, 'Approved', ceoUserId, nowIso(), nowIso());
  run('INSERT INTO advance_salaries (company_id, employee_id, amount_minor, reason, month, status, created_at) VALUES (?,?,?,?,?,?,?)',
    cid, bySlug('rafiul').id, toMinor(3000), 'Medical expense', month, 'Pending', nowIso());
  run('INSERT INTO advance_salaries (company_id, employee_id, amount_minor, reason, month, status, created_at) VALUES (?,?,?,?,?,?,?)',
    cid, bySlug('sunam').id, toMinor(2000), 'Travel advance', month, 'Pending', nowIso());
  run('INSERT INTO employee_loans (company_id, employee_id, principal_minor, installment_minor, remaining_minor, reason, status, decided_by, decided_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    cid, bySlug('jubaeair').id, toMinor(60000), toMinor(10000), toMinor(50000), 'Motorcycle purchase', 'Approved', ceoUserId, nowIso(), nowIso());
  run('INSERT INTO employee_loans (company_id, employee_id, principal_minor, installment_minor, remaining_minor, reason, status, created_at) VALUES (?,?,?,?,?,?,?,?)',
    cid, bySlug('shahariar').id, toMinor(30000), toMinor(5000), toMinor(30000), 'Laptop purchase', 'Pending', nowIso());

  // -------------------------------------------------------------------------
  // Recruitment
  // -------------------------------------------------------------------------
  const jobs = [
    ['Junior Software Engineer', dId('Developer'), 'Dhaka', 'Open', 'Work on internal HR tools, dashboards and REST APIs with the product team.'],
    ['Executive — Client Support', dId('Executive'), 'Chattogram', 'Open', 'Handle client calls, support tickets and service follow-ups.'],
    ['Software Quality Assurance Engineer', dId('Developer'), 'Dhaka', 'Closed', 'Write test plans, regression suites and release checklists.'],
  ];
  const jobIds = [];
  for (const [title, dep, loc, status, desc] of jobs) {
    const r = run('INSERT INTO jobs (company_id, title, department_id, location, type, description, status, created_at) VALUES (?,?,?,?,?,?,?,?)',
      cid, title, dep, loc, 'full_time', desc, status, nowIso());
    jobIds.push(r.id);
  }
  const applicants = [
    ['Arif Chowdhury', 'arif@example.com', '01812000001', 0, 'Interview', 'Strong JavaScript fundamentals.'],
    ['Sumaiya Islam', 'sumaiya@example.com', '01812000002', 0, 'Applied', 'Fresh graduate, CSE.'],
    ['Tanjil Ahmed', 'tanjil@example.com', '01812000003', 0, 'Screening', 'Two years of React experience.'],
    ['Nusrat Jahan', 'nusrat.j@example.com', '01812000004', 1, 'Interview', 'Three years in client support.'],
    ['Rashed Khan', 'rashed@example.com', '01812000005', 1, 'Rejected', 'Salary expectation too high.'],
    ['Mim Akter', 'mim@example.com', '01812000006', 2, 'Hired', 'QA automation experience.'],
    ['Sabbir Rahman', 'sabbir@example.com', '01812000007', 2, 'Applied', 'Manual testing background.'],
    ['Farhana Yasmin', 'farhana@example.com', '01812000008', 0, 'Applied', 'Referral from current employee.'],
    ['Jahid Hasan', 'jahid@example.com', '01812000009', 1, 'Screening', 'Good communication skills.'],
  ];
  for (const [name, email, phone, jIdx, status, notes] of applicants) {
    run('INSERT INTO applicants (company_id, job_id, name, email, phone, status, interview_at, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      cid, jobIds[jIdx], name, email, phone, status, status === 'Interview' ? addDaysStr(today, rint(2, 8)) : null, notes, nowIso());
  }

  // -------------------------------------------------------------------------
  // Assets
  // -------------------------------------------------------------------------
  const assetDefs = [
    ['AST-001', 'Dell Latitude 5440', 'Laptop', 'alfaz'],
    ['AST-002', 'Dell Latitude 5440', 'Laptop', 'rezaul'],
    ['AST-003', 'MacBook Air M2', 'Laptop', 'jubaeair'],
    ['AST-004', 'Dell Latitude 5440', 'Laptop', 'rabiyul'],
    ['AST-005', 'HP ProBook 450', 'Laptop', 'rasel.mahmud'],
    ['AST-006', 'Lenovo ThinkPad E14', 'Laptop', 'maruf'],
    ['AST-007', 'Samsung Monitor 24"', 'Monitor', 'shahariar'],
    ['AST-008', 'Samsung Monitor 24"', 'Monitor', 'mominul'],
    ['AST-009', 'Logitech Wireless Keyboard', 'Accessory', 'thafujul'],
    ['AST-010', 'Dell Docking Station', 'Accessory', 'rafiul'],
    ['AST-011', 'Xiaomi Redmi Note 13', 'Phone', 'saklain'],
    ['AST-012', 'Cisco IP Phone', 'Phone', 'ibnul'],
    ['AST-013', 'Projector Epson X49', 'Equipment', null],
    ['AST-014', 'Logitech Wireless Mouse', 'Accessory', null],
  ];
  for (const [tag, name, type, slug] of assetDefs) {
    const e = slug ? bySlug(slug) : null;
    run('INSERT INTO assets (company_id, tag, name, type, status, assigned_employee_id, assigned_at) VALUES (?,?,?,?,?,?,?)',
      cid, tag, name, type, e ? 'Assigned' : 'Available', e ? e.id : null, e ? e.joining : null);
  }

  // -------------------------------------------------------------------------
  // Performance reviews (every employee, last quarter)
  // -------------------------------------------------------------------------
  const feedbacks = [
    'Consistent delivery and good ownership of assigned work.',
    'Strong team player. Can improve documentation quality.',
    'Exceeded targets this quarter. Keep it up.',
    'Good progress. Needs to improve response time on tickets.',
    'Reliable and punctual. Shows leadership potential.',
  ];
  for (const e of emps) {
    const score = Math.round((3.2 + rnd() * 1.7) * 10) / 10;
    run('INSERT INTO performance_reviews (company_id, employee_id, period, targets, kpis_json, score, feedback, reviewer_id, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      cid, e.id, `${year}-Q3`, 'Complete assigned sprint tasks, maintain attendance and submit daily reports.',
      JSON.stringify([{ kpi: 'Task completion', target: '90%', achieved: `${rint(80, 100)}%` }, { kpi: 'Attendance', target: '95%', achieved: `${rint(88, 100)}%` }]),
      score, pick(feedbacks), ceo.userId, nowIso());
  }

  // -------------------------------------------------------------------------
  // Recognition
  // -------------------------------------------------------------------------
  const recReasons = [
    'Great support during the payroll migration.',
    'Handled a critical client escalation on the spot.',
    'Helped the team finish the release before deadline.',
    'Found and fixed a production bug quickly.',
    'Excellent communication with the client.',
    'Took extra responsibility during the holiday week.',
    'Clean documentation for the new onboarding flow.',
    'Best attendance and punctuality this month.',
  ];
  const givers = [bySlug('saikat'), bySlug('shahadat'), bySlug('rokknuzzaman'), bySlug('rasel')];
  for (let i = 0; i < 16; i++) {
    const to = emps[3 + Math.floor(rnd() * (emps.length - 3))];
    let from = pick(givers);
    if (from.id === to.id) from = bySlug('saikat');
    run('INSERT INTO recognitions (company_id, from_employee_id, to_employee_id, points, reason, created_at) VALUES (?,?,?,?,?,?)',
      cid, from.id, to.id, rint(2, 10) * 5, pick(recReasons), nowIso());
  }

  // -------------------------------------------------------------------------
  // eNPS survey (current month) with responses
  // -------------------------------------------------------------------------
  const survey = run('INSERT INTO enps_surveys (company_id, month, status, created_at) VALUES (?,?,?,?)', cid, month, 'Open', nowIso());
  for (let i = 0; i < 22; i++) {
    const score = rnd() < 0.72 ? rint(8, 10) : rnd() < 0.6 ? rint(7, 7) : rint(4, 6);
    const e = emps[3 + (i % (emps.length - 3))];
    run('INSERT INTO enps_responses (company_id, survey_id, department_id, score, created_at) VALUES (?,?,?,?,?)',
      cid, survey.id, e.deptId, score, nowIso());
  }
  run("INSERT OR IGNORE INTO enps_surveys (company_id, month, status, created_at) VALUES (?,?,?,?)", cid, prevMonth, 'Closed', nowIso());

  // -------------------------------------------------------------------------
  // Notices
  // -------------------------------------------------------------------------
  const notices = [
    ['Office closed on Victory Day', 'The office will remain closed on 16 December. All employees are requested to plan their work accordingly.', 1],
    ['Monthly team meeting', 'The monthly team meeting will be held on the first Sunday of next month at 10:00 AM in the conference room.', 0],
    ['Eid holiday schedule', 'The holiday schedule for the upcoming festival will be shared by HR. Please inform your team lead about leave plans early.', 1],
    ['Annual office picnic', 'This year our annual picnic is planned for next month. Please fill the participation form at the help desk.', 0],
    ['Salary disbursement date', 'Salary for this month will be disbursed on the 30th through bank transfer and bKash.', 0],
  ];
  const noticeIds = [];
  for (const [title, body, important] of notices) {
    const r = run('INSERT INTO notices (company_id, title, body, important, created_by, created_at) VALUES (?,?,?,?,?,?)',
      cid, title, body, important, ceoUserId, nowIso());
    noticeIds.push(r.id);
  }
  noticeIds.forEach(() => {});

  // -------------------------------------------------------------------------
  // Help desk tickets
  // -------------------------------------------------------------------------
  const tickets = [
    ['Salary', 'Payslip clarification', 'Please clarify the transport allowance line on my last payslip.', 'Normal', 'Resolved', 'rasel'],
    ['Attendance', 'Late entry mark on 2 days', 'I was in a client visit on those days. Please correct my attendance.', 'Normal', 'Open', 'saklain'],
    ['IT', 'Laptop is very slow after update', 'My laptop takes 10 minutes to boot after the last Windows update.', 'High', 'In Progress', 'maruf'],
    ['Leave', 'Leave balance mismatch', 'My casual leave balance shows fewer days than I expected.', 'Low', 'Open', 'mohua'],
    ['Facilities', 'AC not working in meeting room', 'The meeting room AC is not cooling properly.', 'Normal', 'Resolved', 'taposy'],
    ['Salary', 'bKash number update', 'Please update my salary bKash number to the one given in onboarding.', 'Normal', 'Open', 'sunam'],
  ];
  for (const [cat, subject, body, priority, status, slug] of tickets) {
    const e = bySlug(slug);
    const t = run('INSERT INTO tickets (company_id, employee_id, category, subject, body, priority, status, created_at) VALUES (?,?,?,?,?,?,?,?)',
      cid, e.id, cat, subject, body, priority, status, nowIso());
    if (status !== 'Open') {
      run('INSERT INTO ticket_replies (company_id, ticket_id, author_id, body, created_at) VALUES (?,?,?,?,?)',
        cid, t.id, ceoUserId, 'Thanks for reporting. We are looking into this and will update you soon.', nowIso());
    }
    if (status === 'Resolved') {
      run('INSERT INTO ticket_replies (company_id, ticket_id, author_id, body, created_at) VALUES (?,?,?,?,?)',
        cid, t.id, ceoUserId, 'This has been resolved. Please check and confirm.', nowIso());
    }
  }

  // -------------------------------------------------------------------------
  // Daily reports for last 6 weekdays with ratings
  // -------------------------------------------------------------------------
  const reportTexts = [
    'Completed assigned tasks and followed up with the team on pending items.',
    'Fixed client issues and updated the support tracker.',
    'Worked on sprint tasks and reviewed two pull requests.',
    'Handled client calls and prepared the weekly follow-up list.',
    'Tested new features and logged bugs in the tracker.',
    'Prepared reports for the management meeting.',
  ];
  const reporters = ['alfaz', 'rezaul', 'jubaeair', 'rasel', 'saklain', 'mohua', 'maruf', 'rafiul', 'sohel', 'taposy'];
  const raters = [ceo.userId, bySlug('shahadat').userId, bySlug('rokknuzzaman').userId];
  let dayChecked = 0;
  for (let i = 0; i < 14 && dayChecked < 6; i++) {
    const iso = addDaysStr(today, -i);
    const dow = new Date(iso + 'T00:00:00Z').getUTCDay();
    if (dow === 5 || holidays.has(iso)) continue;
    dayChecked++;
    for (const slug of reporters) {
      const e = bySlug(slug);
      if (e.joining > iso) continue;
      if (rnd() < 0.35) continue;
      const rep = run('INSERT OR IGNORE INTO daily_reports (company_id, employee_id, date, content, hours, created_at) VALUES (?,?,?,?,?,?)',
        cid, e.id, iso, pick(reportTexts), 7 + Math.round(rnd() * 3), nowIso());
      if (!rep.changes) continue;
      for (const raterId of raters) {
        if (rnd() < 0.6) {
          run('INSERT OR IGNORE INTO daily_report_ratings (company_id, report_id, rater_id, stars, note, created_at) VALUES (?,?,?,?,?,?)',
            cid, rep.id, raterId, rnd() < 0.7 ? 5 : 4, 'Good work', nowIso());
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // Onboarding tasks + documents for every employee
  // -------------------------------------------------------------------------
  const onboardTemplate = [
    ['Submit documents', 'HR', 3], ['Sign offer / appointment letter', 'HR', 2], ['Collect bank / bKash details', 'Accounts', 5],
    ['Assign assets', 'IT', 2], ['Create email and accounts', 'IT', 1], ['Department introduction', 'Manager', 7], ['Probation end reminder', 'HR', 90],
  ];
  const recentJoiners = new Set([...emps].sort((a, b) => (a.joining < b.joining ? 1 : -1)).slice(0, 3).map((e) => e.id));
  for (const e of emps) {
    for (const [title, owner, offset] of onboardTemplate) {
      const due = addDaysStr(e.joining, offset);
      const done = recentJoiners.has(e.id) ? (rnd() < 0.25 ? 1 : 0) : (due < today && rnd() < 0.8 ? 1 : 0);
      run('INSERT INTO onboarding_tasks (company_id, employee_id, title, owner, due_date, done, done_by, done_at, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
        cid, e.id, title, owner, due, done, done ? ceoUserId : null, done ? nowIso() : null, nowIso());
    }
    run('INSERT INTO employee_documents (company_id, employee_id, title, file_name, uploaded_by, uploaded_at) VALUES (?,?,?,?,?,?)',
      cid, e.id, 'Appointment letter', `appointment-${e.code}.pdf`, ceoUserId, nowIso());
    run('INSERT INTO employee_documents (company_id, employee_id, title, file_name, uploaded_by, uploaded_at) VALUES (?,?,?,?,?,?)',
      cid, e.id, 'NID copy', `nid-${e.code}.pdf`, ceoUserId, nowIso());
  }

  // Custom fields + values
  const cf1 = run("INSERT INTO employee_custom_fields (company_id, field_key, label, type, required, options_json, created_at) VALUES (?,?,?,?,?,?,?)",
    cid, 'tshirt_size', 'T-Shirt Size', 'select', 0, JSON.stringify(['S', 'M', 'L', 'XL', 'XXL']), nowIso());
  const cf2 = run("INSERT INTO employee_custom_fields (company_id, field_key, label, type, required, options_json, created_at) VALUES (?,?,?,?,?,?,?)",
    cid, 'linkedin', 'LinkedIn Profile', 'text', 0, '[]', nowIso());
  for (const e of emps) {
    run('INSERT INTO employee_custom_values (company_id, employee_id, field_id, value) VALUES (?,?,?,?)', cid, e.id, cf1.id, pick(['S', 'M', 'L', 'XL']));
    run('INSERT INTO employee_custom_values (company_id, employee_id, field_id, value) VALUES (?,?,?,?)', cid, e.id, cf2.id, `https://linkedin.com/in/${e.slug}`);
  }

  // -------------------------------------------------------------------------
  // Payroll settings: small tax slab + PF so payslips look realistic
  // -------------------------------------------------------------------------
  setSetting(cid, 'payroll', {
    taxSlabs: [{ upTo: 30000, rate: 0 }, { upTo: 60000, rate: 5 }, { upTo: null, rate: 10 }],
    pfEmployeeRate: 0, pfCompanyRate: 0, gratuityMonths: 0,
    overtimeRateMinor: 0, lateDeductionMinor: 0, absentDeductionMode: 'daily',
  });

  // -------------------------------------------------------------------------
  // Second tenant for isolation demo
  // -------------------------------------------------------------------------
  const c2 = provisionCompany('Beta Textiles Ltd', 'beta@autonovaq.com', '0299887766');
  addUser(c2, 'Beta Admin', 'beta@autonovaq.com', 'beta123', 'company_admin', null);
  const b2branch = get('SELECT id FROM branches WHERE company_id = ?', c2).id;
  const b2shift = get('SELECT id FROM shifts WHERE company_id = ?', c2).id;
  const b2dept = get('SELECT id FROM departments WHERE company_id = ?', c2).id;
  const b2desig = get('SELECT id FROM designations WHERE company_id = ?', c2).id;
  addEmployee(c2, {
    code: 'BET-0001', name: 'Beta Employee One', email: 'one@beta.com', phone: '01911000001',
    department_id: b2dept, designation_id: b2desig, branch_id: b2branch, shift_id: b2shift,
    joining_date: today, basic: 30000, house: 12000, medical: 2000, transport: 1500,
    blood_group: 'B+', emergency_name: 'Beta Contact', emergency_relation: 'Father',
  });

  console.log('Seed complete.');
  console.log('Logins:');
  console.log('  saikat@autonovaq.com / ceo123          (CEO — CEO Panel + admin power)');
  console.log('  shahadat@autonovaq.com / admin123      (CTO — admin power)');
  console.log('  rokknuzzaman@autonovaq.com / admin123  (CMO — admin power)');
  console.log('  rasel@autonovaq.com / emp123           (Employee self-service)');
  console.log('  superadmin@autonovaq.com / super123    (Platform admin)');
  console.log('  beta@autonovaq.com / beta123           (Second tenant)');
  console.log(`Employees: ${emps.length} | Attendance rows: ${get('SELECT COUNT(*) AS n FROM attendance WHERE company_id = ?', cid).n} | Payroll runs: ${get('SELECT COUNT(*) AS n FROM payroll_runs WHERE company_id = ?', cid).n}`);
}

seed();

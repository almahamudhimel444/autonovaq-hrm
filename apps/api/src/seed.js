import { all, get, run, tx } from './db.js';
import { nowIso, dhakaDate, toMinor, setSetting } from './util.js';
import { hashPassword } from './auth.js';
import { provisionCompany } from './routes/auth.js';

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
      basic_salary_minor, house_rent_minor, medical_minor, transport_minor, other_allowance_minor, bank_account, bkash_number, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    cid, data.code, data.name, data.email, data.phone, data.address || 'Dhaka', data.emergency || '01700000000',
    data.department_id, data.designation_id, data.branch_id, data.shift_id, data.joining_date, data.dob || null,
    'full_time', data.status || 'Active', toMinor(data.basic), toMinor(data.house), toMinor(data.medical),
    toMinor(data.transport), 0, data.bank || `AC-${data.code}`, data.bkash || `017${String(Math.floor(Math.random() * 90000000) + 10000000)}`, nowIso());
  return r.id;
}

function seed() {
  if (get('SELECT id FROM users WHERE email = ?', 'admin@autonovaq.com')) {
    console.log('Seed already present. Demo logins:');
    console.log('  admin@autonovaq.com / admin123        (Company Admin)');
    console.log('  employee@autonovaq.com / emp123       (Employee self-service)');
    console.log('  superadmin@autonovaq.com / super123   (Super Admin)');
    console.log('  beta@autonovaq.com / beta123          (Second tenant)');
    return;
  }
  ensurePlans();

  // Superadmin
  run("INSERT INTO users (company_id, name, email, password_hash, role, status, created_at) VALUES (NULL,?,?,?,?,?,?)",
    'AutoNovaQ Super Admin', 'superadmin@autonovaq.com', hashPassword('super123'), 'superadmin', 'active', nowIso());

  // Company 1
  const cid = provisionCompany('AutoNovaQ Demo Ltd', 'admin@autonovaq.com', '0222334455');
  run('UPDATE companies SET plan_id = (SELECT id FROM plans WHERE code = ?) WHERE id = ?', 'growth', cid);
  run("INSERT INTO users (company_id, name, email, password_hash, role, status, created_at) VALUES (?,?,?,?,?,?,?)",
    cid, 'Rahima Akter', 'admin@autonovaq.com', hashPassword('admin123'), 'company_admin', 'active', nowIso());

  const depts = all('SELECT id, name FROM departments WHERE company_id = ?', cid);
  const desigs = all('SELECT id, name FROM designations WHERE company_id = ?', cid);
  const branches = all('SELECT id FROM branches WHERE company_id = ?', cid);
  const shifts = all('SELECT id FROM shifts WHERE company_id = ?', cid);
  const dId = (name) => depts.find((d) => d.name === name)?.id;
  const gId = (name) => desigs.find((d) => d.name === name)?.id;

  const today = dhakaDate();
  const year = today.slice(0, 4);
  const thisMonth = today.slice(0, 7);

  const employees = [
    { code: 'EMP-0001', name: 'Tanvir Hasan', email: 'employee@autonovaq.com', phone: '01711000001', department_id: dId('IT'), designation_id: gId('Engineer'), joining_date: `${year}-01-15`, dob: `1996-${today.slice(5, 7)}-12`, basic: 60000, house: 24000, medical: 4000, transport: 3000, bank: 'DBBL-1002003001' },
    { code: 'EMP-0002', name: 'Nusrat Jahan', email: 'nusrat@autonovaq.com', phone: '01711000002', department_id: dId('Human Resources'), designation_id: gId('Manager'), joining_date: `${year}-02-01`, dob: '1992-05-20', basic: 80000, house: 32000, medical: 5000, transport: 4000, bank: 'DBBL-1002003002' },
    { code: 'EMP-0003', name: 'Rafiqul Islam', email: 'rafiq@autonovaq.com', phone: '01711000003', department_id: dId('Accounts'), designation_id: gId('Accountant'), joining_date: `${year}-03-10`, dob: '1990-11-05', basic: 50000, house: 20000, medical: 3500, transport: 2500, bank: 'DBBL-1002003003' },
    { code: 'EMP-0004', name: 'Sadia Rahman', email: 'sadia@autonovaq.com', phone: '01711000004', department_id: dId('Sales'), designation_id: gId('Executive'), joining_date: `${year}-04-05`, dob: '1998-07-17', basic: 35000, house: 14000, medical: 2500, transport: 2000, bank: 'DBBL-1002003004' },
    { code: 'EMP-0005', name: 'Imran Kabir', email: 'imran@autonovaq.com', phone: '01711000005', department_id: dId('Operations'), designation_id: gId('Officer'), joining_date: `${year}-05-20`, dob: '1995-09-09', basic: 40000, house: 16000, medical: 3000, transport: 2000, bank: 'DBBL-1002003005' },
    { code: 'EMP-0006', name: 'Farzana Begum', email: 'farzana@autonovaq.com', phone: '01711000006', department_id: dId('Human Resources'), designation_id: gId('Officer'), joining_date: `${year}-06-01`, dob: `${year}-12-01`, basic: 38000, house: 15200, medical: 2800, transport: 2000, bank: 'DBBL-1002003006' },
    { code: 'EMP-0007', name: 'Shakil Ahmed', email: 'shakil@autonovaq.com', phone: '01711000007', department_id: dId('IT'), designation_id: gId('Executive'), joining_date: `${year}-07-11`, dob: '1999-03-25', basic: 32000, house: 12800, medical: 2400, transport: 1800, bank: 'DBBL-1002003007' },
    { code: 'EMP-0008', name: 'Mim Akter', email: 'mim@autonovaq.com', phone: '01711000008', department_id: dId('Sales'), designation_id: gId('Officer'), joining_date: `${year}-08-03`, dob: '1997-01-30', basic: 36000, house: 14400, medical: 2600, transport: 2000, bank: 'DBBL-1002003008' },
  ];
  const empIds = [];
  for (const e of employees) {
    const id = addEmployee(cid, { ...e, branch_id: branches[0].id, shift_id: shifts[0].id });
    empIds.push(id);
  }
  // Employee login for EMP-0001
  const u = run("INSERT INTO users (company_id, name, email, password_hash, role, status, employee_id, created_at) VALUES (?,?,?,?,?,?,?,?)",
    cid, 'Tanvir Hasan', 'employee@autonovaq.com', hashPassword('emp123'), 'employee', 'active', empIds[0], nowIso());
  run('UPDATE employees SET user_id = ? WHERE id = ?', u.id, empIds[0]);

  // Onboarding tasks for EMP-0001 (mark some done)
  const template = [['Submit documents', 'HR', 1], ['Sign offer / appointment letter', 'HR', 1], ['Collect bank / bKash details', 'Accounts', 1],
    ['Assign assets', 'IT', 0], ['Create email and accounts', 'IT', 1], ['Department introduction', 'Manager', 1], ['Probation end reminder', 'HR', 0]];
  for (const [title, owner, done] of template) {
    run('INSERT INTO onboarding_tasks (company_id, employee_id, title, owner, due_date, done, done_by, done_at, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      cid, empIds[0], title, owner, today, done, done ? u.id : null, done ? nowIso() : null, nowIso());
  }

  // Attendance for the last 10 weekdays
  const base = new Date(today + 'T00:00:00Z');
  for (let i = 0; i < 10; i++) {
    const d = new Date(base.getTime() - i * 86400000);
    const dow = d.getUTCDay();
    if (dow === 5) continue; // Friday off
    const iso = d.toISOString().slice(0, 10);
    for (let j = 0; j < empIds.length; j++) {
      if (i === 1 && j === 3) {
        run('INSERT INTO attendance (company_id, employee_id, date, status, method, note, created_at) VALUES (?,?,?,?,?,?,?)',
          cid, empIds[j], iso, 'Absent', 'system', null, nowIso());
        continue;
      }
      const late = (j === 2 && i % 3 === 0) ? 25 : 0;
      run('INSERT INTO attendance (company_id, employee_id, date, check_in, check_out, status, method, late_minutes, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
        cid, empIds[j], iso, `${iso}T03:${late ? '25' : '05'}:00.000Z`, `${iso}T12:05:00.000Z`, 'Present', 'gps', late, nowIso());
    }
  }
  // Today: first 5 present
  for (let j = 0; j < 5; j++) {
    run(`INSERT INTO attendance (company_id, employee_id, date, check_in, status, method, late_minutes, created_at) VALUES (?,?,?,?,?,?,?,?)
         ON CONFLICT(employee_id, date) DO NOTHING`, cid, empIds[j], today, `${today}T03:05:00.000Z`, 'Present', 'gps', 0, nowIso());
  }

  // Leave request (pending) for employee 4
  const lt = get("SELECT id FROM leave_types WHERE company_id = ? AND name = 'Casual Leave'", cid);
  run('INSERT INTO leave_requests (company_id, employee_id, leave_type_id, from_date, to_date, days, reason, status, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    cid, empIds[3], lt.id, today, today, 1, 'Family program', 'Pending', nowIso());

  // Daily reports for last 2 days + ratings
  const u2 = get('SELECT id FROM users WHERE email = ?', 'admin@autonovaq.com').id;
  for (let k = 0; k < 3; k++) {
    const empId = empIds[k];
    const date = new Date(base.getTime() - k * 86400000).toISOString().slice(0, 10);
    const r = run('INSERT INTO daily_reports (company_id, employee_id, date, content, hours, created_at) VALUES (?,?,?,?,?,?)',
      cid, empId, date, 'Completed assigned tasks and followed up with the team on pending items.', 8, nowIso());
    if (k !== 0) {
      run('INSERT INTO daily_report_ratings (company_id, report_id, rater_id, stars, note, created_at) VALUES (?,?,?,?,?,?)',
        cid, r.id, u2, 5 - k, 'Good work', nowIso());
    }
  }

  // Notices
  run('INSERT INTO notices (company_id, title, body, important, created_by, created_at) VALUES (?,?,?,?,?,?)',
    cid, 'Office closed on Victory Day', 'The office will remain closed on 16 December. All employees are requested to plan their work accordingly.', 1, u2, nowIso());
  run('INSERT INTO notices (company_id, title, body, important, created_by, created_at) VALUES (?,?,?,?,?,?)',
    cid, 'Monthly team meeting', 'The monthly team meeting will be held on the first Sunday of next month at 10:00 AM.', 0, u2, nowIso());

  // Recruitment
  const job = run('INSERT INTO jobs (company_id, title, department_id, location, type, description, status, created_at) VALUES (?,?,?,?,?,?,?,?)',
    cid, 'Junior Software Engineer', dId('IT'), 'Dhaka', 'full_time', 'Work on internal HR tools and APIs.', 'Open', nowIso());
  run('INSERT INTO applicants (company_id, job_id, name, email, phone, status, created_at) VALUES (?,?,?,?,?,?,?)',
    cid, job.id, 'Arif Chowdhury', 'arif@example.com', '01812000001', 'Interview', nowIso());
  run('INSERT INTO applicants (company_id, job_id, name, email, phone, status, created_at) VALUES (?,?,?,?,?,?,?)',
    cid, job.id, 'Sumaiya Islam', 'sumaiya@example.com', '01812000002', 'Applied', nowIso());

  // Assets
  run("INSERT INTO assets (company_id, tag, name, type, status, assigned_employee_id, assigned_at) VALUES (?,?,?,?,?,?,?)",
    cid, 'AST-001', 'Dell Latitude 5440', 'Laptop', 'Assigned', empIds[0], nowIso());
  run("INSERT INTO assets (company_id, tag, name, type, status) VALUES (?,?,?,?,?)", cid, 'AST-002', 'Samsung Monitor 24"', 'Monitor', 'Available');

  // Recognition
  run('INSERT INTO recognitions (company_id, from_employee_id, to_employee_id, points, reason, created_at) VALUES (?,?,?,?,?,?)',
    cid, empIds[0], empIds[1], 20, 'Great support during the payroll migration.', nowIso());

  // Help desk ticket
  const tk = run('INSERT INTO tickets (company_id, employee_id, category, subject, body, priority, status, created_at) VALUES (?,?,?,?,?,?,?,?)',
    cid, empIds[0], 'Salary', 'Payslip clarification', 'Please clarify the transport allowance line on my last payslip.', 'Normal', 'Open', nowIso());
  run('INSERT INTO ticket_replies (company_id, ticket_id, author_id, body, created_at) VALUES (?,?,?,?,?)',
    cid, tk.id, u2, 'We are checking this and will reply shortly.', nowIso());

  // Bonus budget setting
  setSetting(cid, 'bonusBudget', { allocatedMinor: 5000000 });
  setSetting(cid, 'payroll', {
    taxSlabs: [], pfEmployeeRate: 0, pfCompanyRate: 0, gratuityMonths: 0,
    overtimeRateMinor: 0, lateDeductionMinor: 0, absentDeductionMode: 'daily',
  });

  // Company 2 for tenant isolation demo
  const c2 = provisionCompany('Beta Textiles Ltd', 'beta@autonovaq.com', '0299887766');
  run("INSERT INTO users (company_id, name, email, password_hash, role, status, created_at) VALUES (?,?,?,?,?,?,?)",
    c2, 'Beta Admin', 'beta@autonovaq.com', hashPassword('beta123'), 'company_admin', 'active', nowIso());
  const b2branch = get('SELECT id FROM branches WHERE company_id = ?', c2).id;
  const b2shift = get('SELECT id FROM shifts WHERE company_id = ?', c2).id;
  const b2dept = get('SELECT id FROM departments WHERE company_id = ?', c2).id;
  const b2desig = get('SELECT id FROM designations WHERE company_id = ?', c2).id;
  addEmployee(c2, { code: 'BET-0001', name: 'Beta Employee One', email: 'one@beta.com', phone: '01911000001',
    department_id: b2dept, designation_id: b2desig, branch_id: b2branch, shift_id: b2shift, joining_date: today, basic: 30000, house: 12000, medical: 2000, transport: 1500 });

  console.log('Seed complete.');
  console.log('Demo logins:');
  console.log('  admin@autonovaq.com / admin123        (Company Admin)');
  console.log('  employee@autonovaq.com / emp123       (Employee self-service)');
  console.log('  superadmin@autonovaq.com / super123   (Super Admin)');
  console.log('  beta@autonovaq.com / beta123          (Second tenant)');
}

seed();

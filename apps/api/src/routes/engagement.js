import { Hono } from 'hono';
import { all, get, run, tx } from '../db.js';
import { nowIso, audit, dhakaDate, dhakaMonth } from '../util.js';
import { employeeForUser, canApprove } from '../auth.js';
import { notify, notifyEmployee, notifyRole } from '../notify.js';

const engagement = new Hono();

// ---------- Daily Report, Rating, Leaderboard ----------
engagement.get('/daily-reports', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const emp = employeeForUser(user);
  const admin = canApprove(user.role);
  const month = c.req.query('month');
  let sql = `
    SELECT r.*, e.name AS employee_name, e.code AS employee_code,
      (SELECT ROUND(AVG(rr.stars), 2) FROM daily_report_ratings rr WHERE rr.report_id = r.id) AS avg_stars,
      (SELECT COUNT(*) FROM daily_report_ratings rr WHERE rr.report_id = r.id) AS rating_count,
      (SELECT rr.stars FROM daily_report_ratings rr WHERE rr.report_id = r.id AND rr.rater_id = ?) AS my_rating
    FROM daily_reports r JOIN employees e ON e.id = r.employee_id
    WHERE r.company_id = ?`;
  const params = [user.sub, cid];
  if (month) { sql += ' AND r.date LIKE ?'; params.push(`${month}%`); }
  if (!admin) { sql += ' AND r.employee_id = ?'; params.push(emp?.id || 0); }
  sql += ' ORDER BY r.date DESC, r.id DESC LIMIT 300';
  return c.json(all(sql, ...params));
});

engagement.post('/daily-reports', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const emp = employeeForUser(user);
  const b = await c.req.json().catch(() => ({}));
  if (!emp) return c.json({ error: 'No employee record linked to this login' }, 400);
  if (!b.content) return c.json({ error: 'Report content is required' }, 400);
  const date = b.date || dhakaDate();
  const existing = get('SELECT id FROM daily_reports WHERE company_id = ? AND employee_id = ? AND date = ?', cid, emp.id, date);
  if (existing) {
    run('UPDATE daily_reports SET content = ?, hours = ? WHERE id = ?', b.content, Number(b.hours || 0), existing.id);
    return c.json(get('SELECT * FROM daily_reports WHERE id = ?', existing.id));
  }
  const r = run('INSERT INTO daily_reports (company_id, employee_id, date, content, hours, created_at) VALUES (?,?,?,?,?,?)',
    cid, emp.id, date, b.content, Number(b.hours || 0), nowIso());
  audit(cid, user.sub, 'dailyReport.submit', 'daily_report', r.id, { date });
  return c.json(get('SELECT * FROM daily_reports WHERE id = ?', r.id));
});

engagement.post('/daily-reports/:id/rate', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const report = get('SELECT * FROM daily_reports WHERE id = ? AND company_id = ?', id, cid);
  if (!report) return c.json({ error: 'Report not found' }, 404);
  const myEmp = employeeForUser(user);
  if (myEmp && myEmp.id === report.employee_id) {
    return c.json({ error: 'You cannot rate your own report' }, 403);
  }
  if (!canApprove(user.role) && !myEmp) return c.json({ error: 'No permission to rate' }, 403);
  const b = await c.req.json().catch(() => ({}));
  const stars = Number(b.stars);
  if (!(stars >= 1 && stars <= 5)) return c.json({ error: 'Stars must be 1 to 5' }, 400);
  run(`INSERT INTO daily_report_ratings (company_id, report_id, rater_id, stars, note, created_at) VALUES (?,?,?,?,?,?)
       ON CONFLICT(report_id, rater_id) DO UPDATE SET stars = excluded.stars, note = excluded.note, created_at = excluded.created_at`,
    cid, id, user.sub, stars, b.note || null, nowIso());
  audit(cid, user.sub, 'dailyReport.rate', 'daily_report', id, { stars });
  return c.json({ ok: true });
});

engagement.get('/daily-reports/leaderboard', (c) => {
  const cid = c.get('companyId');
  const month = c.req.query('month') || dhakaMonth();
  const rows = all(`
    SELECT e.id AS employee_id, e.name AS employee_name, e.code AS employee_code,
           COUNT(rr.id) AS ratings, ROUND(AVG(rr.stars), 2) AS avg_stars,
           COALESCE(SUM(rr.stars), 0) AS total_stars
    FROM daily_report_ratings rr
    JOIN daily_reports r ON r.id = rr.report_id
    JOIN employees e ON e.id = r.employee_id
    WHERE rr.company_id = ? AND r.date LIKE ?
    GROUP BY e.id ORDER BY avg_stars DESC, ratings DESC, total_stars DESC LIMIT 50`, cid, `${month}%`);
  return c.json({ month, rows });
});

// ---------- Recognition ----------
engagement.get('/recognitions', (c) => {
  const cid = c.get('companyId');
  return c.json(all(`
    SELECT rg.*, f.name AS from_name, t.name AS to_name
    FROM recognitions rg JOIN employees f ON f.id = rg.from_employee_id JOIN employees t ON t.id = rg.to_employee_id
    WHERE rg.company_id = ? ORDER BY rg.id DESC LIMIT 200`, cid));
});

engagement.get('/recognitions/leaderboard', (c) => {
  const cid = c.get('companyId');
  const month = c.req.query('month') || dhakaMonth();
  return c.json(all(`
    SELECT e.id AS employee_id, e.name AS employee_name, COUNT(rg.id) AS awards, COALESCE(SUM(rg.points),0) AS points
    FROM recognitions rg JOIN employees e ON e.id = rg.to_employee_id
    WHERE rg.company_id = ? AND rg.created_at LIKE ? GROUP BY e.id ORDER BY points DESC, awards DESC LIMIT 50`, cid, `${month}%`));
});

engagement.post('/recognitions', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const myEmp = employeeForUser(user);
  const b = await c.req.json().catch(() => ({}));
  const toId = Number(b.to_employee_id);
  const fromId = myEmp ? myEmp.id : Number(b.from_employee_id);
  if (!toId) return c.json({ error: 'Select the employee to recognise' }, 400);
  if (!fromId) return c.json({ error: 'Select who is giving the recognition' }, 400);
  if (!get('SELECT id FROM employees WHERE id = ? AND company_id = ?', fromId, cid)) return c.json({ error: 'Giving employee not found' }, 404);
  if (fromId === toId) return c.json({ error: 'You cannot recognise yourself' }, 400);
  if (!get('SELECT id FROM employees WHERE id = ? AND company_id = ?', toId, cid)) return c.json({ error: 'Employee not found' }, 404);
  const pts = Number(b.points);
  const points = Number.isFinite(pts) && pts > 0 ? Math.round(pts) : 10;
  const r = run('INSERT INTO recognitions (company_id, from_employee_id, to_employee_id, points, reason, created_at) VALUES (?,?,?,?,?,?)',
    cid, fromId, toId, points, b.reason || null, nowIso());
  audit(cid, user.sub, 'recognition.give', 'recognition', r.id, { to: toId, points });
  return c.json(get('SELECT * FROM recognitions WHERE id = ?', r.id));
});

// ---------- eNPS (anonymous) ----------
engagement.get('/enps/result', (c) => {
  const cid = c.get('companyId');
  const month = c.req.query('month') || dhakaMonth();
  const survey = get('SELECT * FROM enps_surveys WHERE company_id = ? AND month = ?', cid, month);
  if (!survey) return c.json({ month, response_count: 0, average: null, enps: null, by_department: [] });
  const responses = all('SELECT score, department_id FROM enps_responses WHERE company_id = ? AND survey_id = ?', cid, survey.id);
  const n = responses.length;
  if (!n) return c.json({ month, response_count: 0, average: null, enps: null, by_department: [] });
  const promoters = responses.filter((r) => r.score >= 9).length;
  const detractors = responses.filter((r) => r.score <= 6).length;
  const avg = responses.reduce((s, r) => s + r.score, 0) / n;
  const byDept = all(`
    SELECT COALESCE(d.name, 'Unassigned') AS department_name, COUNT(*) AS count, ROUND(AVG(er.score), 2) AS average
    FROM enps_responses er LEFT JOIN departments d ON d.id = er.department_id
    WHERE er.company_id = ? AND er.survey_id = ? GROUP BY er.department_id ORDER BY average DESC`, cid, survey.id);
  return c.json({
    month, response_count: n, average: Math.round(avg * 100) / 100,
    enps: Math.round(((promoters - detractors) / n) * 100), by_department: byDept,
  });
});

engagement.post('/enps/respond', async (c) => {
  const cid = c.get('companyId');
  const b = await c.req.json().catch(() => ({}));
  const score = Number(b.score);
  if (!(score >= 0 && score <= 10)) return c.json({ error: 'Score must be 0 to 10' }, 400);
  const month = b.month || dhakaMonth();
  tx(() => {
    let survey = get('SELECT * FROM enps_surveys WHERE company_id = ? AND month = ?', cid, month);
    if (!survey) {
      const r = run("INSERT INTO enps_surveys (company_id, month, status, created_at) VALUES (?,?,?,?)", cid, month, 'Open', nowIso());
      survey = { id: r.id };
    }
    run('INSERT INTO enps_responses (company_id, survey_id, department_id, score, comment, created_at) VALUES (?,?,?,?,?,?)',
      cid, survey.id, b.department_id || null, score, null, nowIso()); // comment not stored to keep anonymity strict
  });
  return c.json({ ok: true });
});

// ---------- Notices ----------
engagement.get('/notices', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const admin = canApprove(user.role);
  const emp = employeeForUser(user);
  const branchId = emp?.branch_id || null;
  const rows = all(`
    SELECT n.*,
      (SELECT COUNT(*) FROM notice_reads nr WHERE nr.notice_id = n.id) AS read_count,
      (SELECT COUNT(*) FROM notice_reads nr WHERE nr.notice_id = n.id AND nr.user_id = ?) AS read_by_me
    FROM notices n WHERE n.company_id = ? AND n.deleted_at IS NULL
    ${admin ? '' : 'AND (n.branch_id IS NULL OR n.branch_id = ?)'}
    ORDER BY n.important DESC, n.id DESC LIMIT 200`, ...(admin ? [user.sub, cid] : [user.sub, cid, branchId || 0]));
  return c.json(rows);
});

engagement.post('/notices', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const b = await c.req.json().catch(() => ({}));
  if (!b.title || !b.body) return c.json({ error: 'Title and body are required' }, 400);
  const r = run('INSERT INTO notices (company_id, title, body, branch_id, important, created_by, created_at) VALUES (?,?,?,?,?,?,?)',
    cid, b.title, b.body, b.branch_id || null, b.important ? 1 : 0, user.sub, nowIso());
  audit(cid, user.sub, 'notice.create', 'notice', r.id, { title: b.title });
  notifyRole(cid, ['ceo', 'company_admin', 'hr_manager', 'branch_manager', 'accountant', 'employee'], {
    type: 'notice', title: 'New notice', body: b.title, link: '/app/notices',
  }, user.sub);
  return c.json(get('SELECT * FROM notices WHERE id = ?', r.id));
});

engagement.post('/notices/:id/read', (c) => {
  const cid = c.get('companyId');
  const id = Number(c.req.param('id'));
  const user = c.get('user');
  run('INSERT OR IGNORE INTO notice_reads (notice_id, user_id, read_at) VALUES (?,?,?)', id, user.sub, nowIso());
  return c.json({ ok: true });
});

engagement.delete('/notices/:id', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  // Move to the Notices trash bin (restorable).
  run('UPDATE notices SET deleted_at = ? WHERE id = ? AND company_id = ?', nowIso(), id, cid);
  audit(cid, user.sub, 'notice.trash', 'notice', id, null);
  return c.json({ ok: true });
});

// Celebrations: birthdays + work anniversaries for the current month
engagement.get('/celebrations', (c) => {
  const cid = c.get('companyId');
  const month = dhakaMonth();
  const mm = month.slice(5, 7);
  const emps = all('SELECT id, name, code, date_of_birth, joining_date FROM employees WHERE company_id = ? AND deleted_at IS NULL', cid);
  const birthdays = [];
  const anniversaries = [];
  for (const e of emps) {
    if (e.date_of_birth && e.date_of_birth.slice(5, 7) === mm) {
      birthdays.push({ employee_id: e.id, name: e.name, code: e.code, date: e.date_of_birth });
    }
    if (e.joining_date && e.joining_date.slice(5, 7) === mm) {
      const years = Number(month.slice(0, 4)) - Number(e.joining_date.slice(0, 4));
      if (years >= 1) anniversaries.push({ employee_id: e.id, name: e.name, code: e.code, date: e.joining_date, years });
    }
  }
  birthdays.sort((a, b) => a.date.slice(8, 10).localeCompare(b.date.slice(8, 10)));
  return c.json({ month, birthdays, anniversaries });
});

// ---------- HR Help Desk ----------
engagement.get('/tickets', (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const emp = employeeForUser(user);
  const admin = canApprove(user.role);
  const rows = admin
    ? all(`SELECT t.*, COALESCE(e.name, '—') AS employee_name,
        (SELECT COUNT(*) FROM ticket_replies tr WHERE tr.ticket_id = t.id) AS reply_count
        FROM tickets t LEFT JOIN employees e ON e.id = t.employee_id WHERE t.company_id = ? AND t.deleted_at IS NULL ORDER BY t.id DESC LIMIT 200`, cid)
    : all(`SELECT t.*, (SELECT COUNT(*) FROM ticket_replies tr WHERE tr.ticket_id = t.id) AS reply_count
        FROM tickets t WHERE t.company_id = ? AND t.employee_id = ? AND t.deleted_at IS NULL ORDER BY t.id DESC`, cid, emp?.id || 0);
  return c.json(rows);
});

engagement.post('/tickets', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const emp = employeeForUser(user);
  const b = await c.req.json().catch(() => ({}));
  if (!b.subject || !b.body) return c.json({ error: 'Subject and message are required' }, 400);
  const r = run('INSERT INTO tickets (company_id, employee_id, category, subject, body, priority, status, created_at) VALUES (?,?,?,?,?,?,?,?)',
    cid, emp?.id || Number(b.employee_id) || 0, b.category || 'Other', b.subject, b.body, b.priority || 'Normal', 'Open', nowIso());
  audit(cid, user.sub, 'ticket.create', 'ticket', r.id, { subject: b.subject });
  notifyRole(cid, ['ceo', 'company_admin', 'hr_manager'], {
    type: 'ticket', title: 'New help desk ticket', body: `${emp?.name || 'Employee'} · ${b.subject}`, link: '/app/helpdesk',
  }, user.sub);
  return c.json(get('SELECT * FROM tickets WHERE id = ?', r.id));
});

engagement.get('/tickets/:id', (c) => {
  const cid = c.get('companyId');
  const id = Number(c.req.param('id'));
  const ticket = get(`SELECT t.*, COALESCE(e.name, '—') AS employee_name FROM tickets t LEFT JOIN employees e ON e.id = t.employee_id
    WHERE t.id = ? AND t.company_id = ?`, id, cid);
  if (!ticket) return c.json({ error: 'Ticket not found' }, 404);
  const replies = all(`SELECT tr.*, u.name AS author_name, u.role AS author_role FROM ticket_replies tr
    LEFT JOIN users u ON u.id = tr.author_id WHERE tr.ticket_id = ? ORDER BY tr.id`, id);
  return c.json({ ...ticket, replies });
});

engagement.post('/tickets/:id/replies', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const ticket = get('SELECT * FROM tickets WHERE id = ? AND company_id = ?', id, cid);
  if (!ticket) return c.json({ error: 'Ticket not found' }, 404);
  const b = await c.req.json().catch(() => ({}));
  if (!b.body) return c.json({ error: 'Message is required' }, 400);
  run('INSERT INTO ticket_replies (company_id, ticket_id, author_id, body, created_at) VALUES (?,?,?,?,?)',
    cid, id, user.sub, b.body, nowIso());
  if (canApprove(user.role) && ticket.status === 'Open') {
    run("UPDATE tickets SET status = 'In Progress' WHERE id = ?", id);
  }
  if (canApprove(user.role)) {
    notifyEmployee(cid, ticket.employee_id, { type: 'ticket', title: 'Help desk reply', body: `${ticket.subject}: ${String(b.body).slice(0, 120)}`, link: '/app/helpdesk' });
  } else {
    notifyRole(cid, ['ceo', 'company_admin', 'hr_manager'], { type: 'ticket', title: 'New ticket reply', body: ticket.subject, link: '/app/helpdesk' }, user.sub);
  }
  return c.json({ ok: true });
});

engagement.patch('/tickets/:id', async (c) => {
  const cid = c.get('companyId');
  const user = c.get('user');
  if (!canApprove(user.role)) return c.json({ error: 'Not allowed' }, 403);
  const id = Number(c.req.param('id'));
  const b = await c.req.json().catch(() => ({}));
  if (!['Open', 'In Progress', 'Resolved'].includes(b.status)) return c.json({ error: 'Invalid status' }, 400);
  run('UPDATE tickets SET status = ? WHERE id = ? AND company_id = ?', b.status, id, cid);
  audit(cid, user.sub, 'ticket.status', 'ticket', id, { status: b.status });
  return c.json(get('SELECT * FROM tickets WHERE id = ?', id));
});

export default engagement;

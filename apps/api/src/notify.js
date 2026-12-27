import { all, get, run } from './db.js';
import { nowIso } from './util.js';

// In-app notification for one user.
export function notify(companyId, userId, { type = 'info', title, body = null, link = null } = {}) {
  if (!userId || !title) return;
  run(
    'INSERT INTO notifications (company_id, user_id, type, title, body, link, created_at) VALUES (?,?,?,?,?,?,?)',
    companyId, userId, type, title, body, link, nowIso()
  );
}

// Notify every active user in a company that has one of the given roles.
export function notifyRole(companyId, roles, payload, excludeUserId = null) {
  const list = Array.isArray(roles) ? roles : [roles];
  const marks = list.map(() => '?').join(',');
  const users = all(`SELECT id FROM users WHERE company_id = ? AND status = 'active' AND role IN (${marks})`, companyId, ...list);
  for (const u of users) {
    if (excludeUserId && u.id === excludeUserId) continue;
    notify(companyId, u.id, payload);
  }
}

// Notify the employee linked to a ticket/request row (through employees.user_id).
export function notifyEmployee(companyId, employeeId, payload) {
  const emp = get('SELECT user_id FROM employees WHERE id = ? AND company_id = ?', employeeId, companyId);
  if (emp?.user_id) notify(companyId, emp.user_id, payload);
}

// Queue an email/SMS in the outbox. No provider is configured by default, so
// messages stay 'queued' and can be read by an admin (Settings > Message outbox).
export function queueMessage(companyId, channel, toAddr, subject, body) {
  if (!toAddr) return null;
  const r = run(
    'INSERT INTO outbox (company_id, channel, to_addr, subject, body, status, created_at) VALUES (?,?,?,?,?,?,?)',
    companyId, channel || 'email', toAddr, subject || null, body || null, 'queued', nowIso()
  );
  return r.id;
}

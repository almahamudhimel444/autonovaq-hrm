import { all, get, run } from './db.js';

export function nowIso() {
  return new Date().toISOString();
}

// YYYY-MM-DD in Asia/Dhaka
export function dhakaDate(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(d);
}

export function dhakaMonth(d = new Date()) {
  return dhakaDate(d).slice(0, 7);
}

export function toMinor(v) {
  if (v === null || v === undefined || v === '') return 0;
  return Math.round(Number(v) * 100);
}

export function money(v) {
  return Number(v || 0);
}

export function audit(companyId, userId, action, entity, entityId, detail) {
  run(
    'INSERT INTO audit_logs (company_id, user_id, action, entity, entity_id, detail, created_at) VALUES (?,?,?,?,?,?,?)',
    companyId, userId, action, entity || null, entityId != null ? String(entityId) : null,
    detail ? (typeof detail === 'string' ? detail : JSON.stringify(detail)) : null, nowIso()
  );
}

export function getSetting(companyId, key, fallback = null) {
  const row = get('SELECT value_json FROM settings WHERE company_id = ? AND key = ?', companyId, key);
  if (!row) return fallback;
  try { return JSON.parse(row.value_json); } catch { return fallback; }
}

export function setSetting(companyId, key, value) {
  run(
    `INSERT INTO settings (company_id, key, value_json) VALUES (?,?,?)
     ON CONFLICT(company_id, key) DO UPDATE SET value_json = excluded.value_json`,
    companyId, key, JSON.stringify(value)
  );
}

// Days between two YYYY-MM-DD inclusive that are not weekly off / holiday
export function workingDays(companyId, fromDate, toDate, weeklyOffDays = []) {
  const holidays = new Set(
    all('SELECT date FROM holidays WHERE company_id = ?', companyId).map((r) => r.date)
  );
  const off = new Set(weeklyOffDays.map(Number));
  let count = 0;
  const start = new Date(fromDate + 'T00:00:00Z');
  const end = new Date(toDate + 'T00:00:00Z');
  for (let d = start; d <= end; d = new Date(d.getTime() + 86400000)) {
    const dow = d.getUTCDay();
    const iso = d.toISOString().slice(0, 10);
    if (off.has(dow) || holidays.has(iso)) continue;
    count++;
  }
  return count;
}

export function csvResponse(c, headers, rows, filename) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const body = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  c.header('Content-Type', 'text/csv; charset=utf-8');
  c.header('Content-Disposition', `attachment; filename="${filename}"`);
  return c.body('\uFEFF' + body);
}

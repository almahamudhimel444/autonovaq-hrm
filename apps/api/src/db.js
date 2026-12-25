import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.DB_PATH
  ? resolve(process.env.DB_PATH)
  : resolve(__dirname, '../data/hrm.db');

mkdirSync(dirname(DB_PATH), { recursive: true });

const raw = new DatabaseSync(DB_PATH);
raw.exec('PRAGMA journal_mode = WAL;');
raw.exec('PRAGMA foreign_keys = ON;');
raw.exec(readFileSync(resolve(__dirname, 'schema.sql'), 'utf8'));

// Lightweight migrations for databases created by older versions.
function ensureColumn(table, column, definition) {
  const cols = raw.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    raw.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
ensureColumn('employees', 'nid_number', 'TEXT');
ensureColumn('employees', 'nid_front_url', 'TEXT');
ensureColumn('employees', 'nid_back_url', 'TEXT');
ensureColumn('employees', 'blood_group', 'TEXT');
ensureColumn('employees', 'emergency_name', 'TEXT');
ensureColumn('employees', 'emergency_relation', 'TEXT');
ensureColumn('employees', 'permanent', 'INTEGER NOT NULL DEFAULT 1');
ensureColumn('employees', 'expense_auto_approve', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('employees', 'deleted_at', 'TEXT');
ensureColumn('leave_requests', 'pay_type', "TEXT NOT NULL DEFAULT 'paid'");
ensureColumn('bonuses', 'kind', "TEXT NOT NULL DEFAULT 'regular'");
ensureColumn('bonuses', 'calc_type', "TEXT NOT NULL DEFAULT 'fixed'");
ensureColumn('bonuses', 'percent', 'REAL');
// Soft-delete (per-module trash bin) columns
for (const t of ['branches', 'departments', 'designations', 'shifts', 'leave_types', 'holidays', 'notices', 'jobs', 'applicants', 'assets', 'tickets']) {
  ensureColumn(t, 'deleted_at', 'TEXT');
}

function clean(params) {
  return params.map((p) => (p === undefined ? null : typeof p === 'boolean' ? (p ? 1 : 0) : p));
}

export function all(sql, ...params) {
  return raw.prepare(sql).all(...clean(params));
}

export function get(sql, ...params) {
  return raw.prepare(sql).get(...clean(params));
}

export function run(sql, ...params) {
  const r = raw.prepare(sql).run(...clean(params));
  return { changes: Number(r.changes), id: Number(r.lastInsertRowid) };
}

export function exec(sql) {
  raw.exec(sql);
}

export function tx(fn) {
  raw.exec('BEGIN');
  try {
    const out = fn();
    raw.exec('COMMIT');
    return out;
  } catch (e) {
    raw.exec('ROLLBACK');
    throw e;
  }
}

export { DB_PATH };

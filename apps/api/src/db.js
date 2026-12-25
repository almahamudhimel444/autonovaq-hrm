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

import { sign, verify } from 'hono/jwt';
import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { get } from './db.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'autonovaq-hrm-dev-secret-change-me';

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function checkPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export async function issueToken(user) {
  return sign(
    {
      sub: user.id,
      companyId: user.company_id ?? null,
      role: user.role,
      name: user.name,
      email: user.email,
      exp: Math.floor(Date.now() / 1000) + 30 * 24 * 3600,
    },
    JWT_SECRET
  );
}

// Hono middleware: requires Bearer token, sets c.user and c.companyId
export async function requireAuth(c, next) {
  const header = c.req.header('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return c.json({ error: 'Authentication required' }, 401);
  try {
    const payload = await verify(token, JWT_SECRET, 'HS256');
    c.set('user', payload);
    c.set('companyId', payload.companyId ?? null);
  } catch {
    return c.json({ error: 'Invalid or expired token' }, 401);
  }
  await next();
}

export function requireRole(...roles) {
  return async (c, next) => {
    const u = c.get('user');
    if (!u || !roles.includes(u.role)) return c.json({ error: 'Not allowed' }, 403);
    await next();
  };
}

export function requireCompany(c) {
  const cid = c.get('companyId');
  if (!cid) return null;
  return cid;
}

// Is user allowed to approve? CEO, admin, hr, branch manager, accountant (not employees)
export function canApprove(role) {
  return ['ceo', 'company_admin', 'hr_manager', 'branch_manager', 'accountant'].includes(role);
}

// Owner / partner level access (CEO, company admin, platform admin)
export function isOwnerRole(role) {
  return ['ceo', 'company_admin', 'superadmin'].includes(role);
}

export function employeeForUser(user) {
  if (!user?.companyId) return null;
  return get(
    'SELECT * FROM employees WHERE company_id = ? AND user_id = ?',
    user.companyId, user.sub
  );
}

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import authRoutes, { platform } from './routes/auth.js';
import org from './routes/org.js';
import employees from './routes/employees.js';
import attendance from './routes/attendance.js';
import leave from './routes/leave.js';
import approvals from './routes/approvals.js';
import payroll from './routes/payroll.js';
import engagement from './routes/engagement.js';
import misc from './routes/misc.js';
import trash from './routes/trash.js';
import ceo from './routes/ceo.js';
import extra from './routes/extra.js';
import { requireAuth } from './auth.js';

const app = new Hono();

app.use('*', cors({
  origin: (origin) => origin || '*',
  allowHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  credentials: true,
}));

app.get('/health', (c) => c.json({ ok: true, service: 'shunno-hrm-api' }));

const api = new Hono();
api.route('/', authRoutes);
api.route('/platform', platform);

// everything below requires a company session
const tenant = new Hono();
tenant.use('*', requireAuth);
tenant.route('/', org);
// extra defines /employees/export and /employees/import, so it must come before the /employees/:id route
tenant.route('/', extra);
tenant.route('/', employees);
tenant.route('/', attendance);
tenant.route('/', leave);
tenant.route('/', approvals);
tenant.route('/', payroll);
tenant.route('/', engagement);
tenant.route('/', misc);
tenant.route('/', trash);
tenant.route('/', ceo);

api.route('/', tenant);
app.route('/api/v1', api);

app.notFound((c) => c.json({ error: 'Route not found' }, 404));
app.onError((err, c) => {
  console.error('[api error]', err);
  return c.json({ error: err.message || 'Server error' }, 500);
});

export default app;

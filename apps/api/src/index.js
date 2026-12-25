import { serve } from '@hono/node-server';
import app from './app.js';

const port = Number(process.env.API_PORT || 4000);
serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, (info) => {
  console.log(`AutoNovaQ HRM API running at http://127.0.0.1:${info.port}`);
});

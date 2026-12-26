import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { ApiError, type ApiEnv } from './api';
import auth from './auth';
import workspaceRoutes from './workspaces';
import whatsapp from './whatsapp';
import { whatsappWebhookPath } from '../shared/whatsapp';

const app = new Hono<ApiEnv>();
app.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
});

app.get('/healthz', async (c) => {
  await c.env.DB.prepare('SELECT 1 FROM tenants LIMIT 1').first();
  return c.json({ status: 'ok', service: 'agentwa' });
});

app.all('/api/demo', (c) => c.json({ error: 'Demo publik sudah ditutup.' }, 410));
app.all('/api/demo/*', (c) => c.json({ error: 'Demo publik sudah ditutup.' }, 410));
app.route(whatsappWebhookPath, whatsapp);

const api = new Hono<ApiEnv>();
api.use('*', async (c, next) => {
  const requestId = crypto.randomUUID();
  c.set('requestId', requestId);
  c.header('X-Request-ID', requestId);
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) && c.req.header('origin') !== new URL(c.req.url).origin) {
    throw new ApiError(403, 'bad_origin', 'Asal permintaan tidak valid.');
  }
  await next();
});
api.use('*', bodyLimit({
  maxSize: 24 * 1024,
  onError: () => { throw new ApiError(413, 'body_limit', 'Payload terlalu besar.'); },
}));
api.route('/auth', auth);
api.route('/', workspaceRoutes);
app.route('/api/v1', api);

app.notFound((c) => {
  const requestId = c.get('requestId');
  return requestId
    ? c.json({ error: 'Rute tidak ditemukan.', code: 'not_found', requestId }, 404)
    : c.json({ error: 'Rute tidak ditemukan.' }, 404);
});
app.onError((error, c) => {
  const requestId = c.get('requestId');
  if (error instanceof ApiError) {
    return c.json({ error: error.message, code: error.code, requestId }, error.status);
  }
  const message = 'Layanan sementara tidak tersedia.';
  return requestId ? c.json({ error: message, code: 'unavailable', requestId }, 503) : c.json({ error: message }, 503);
});

export default app;

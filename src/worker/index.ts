import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { ApiError, type ApiEnv } from './api';
import auth from './auth';
import workspaceRoutes from './workspaces';
import { demoCatalog, getDemoData, mockReply } from './demo';

const app = new Hono<ApiEnv>();
app.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
});

app.get('/healthz', async (c) => {
  const demo = await c.env.DB.prepare("SELECT 1 AS ready FROM tenants WHERE id = 'demo-sablon'").first();
  if (!demo) return c.json({ status: 'unavailable' }, 503);
  return c.json({ status: 'ok', service: 'agentwa', mode: 'demo' });
});

app.get('/api/demo', async (c) => {
  const data = await getDemoData(c.env.DB);
  return data ? c.json(data) : c.json({ error: 'Demo belum tersedia.' }, 503);
});

app.post('/api/demo/chat', bodyLimit({
  maxSize: 4096,
  onError: (c) => c.json({ error: 'Pesan terlalu panjang.' }, 413),
}), async (c) => {
  if (c.env.LLM_PROVIDER !== 'mock') return c.json({ error: 'Demo belum tersedia.' }, 503);
  if (c.req.header('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return c.json({ error: 'Gunakan application/json.' }, 415);
  }
  const body: unknown = await c.req.json().catch(() => null);
  const message = body && typeof body === 'object' && 'message' in body ? body.message : null;
  if (typeof message !== 'string' || !message.trim() || message.length > 400) {
    return c.json({ error: 'Isi pertanyaan dengan 1–400 karakter.' }, 400);
  }
  return c.json(await mockReply(message, demoCatalog(c.env.DB)));
});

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

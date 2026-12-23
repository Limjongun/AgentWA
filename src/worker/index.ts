import type { D1Database } from "@cloudflare/workers-types";
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { demoCatalog, getDemoData, mockReply } from './demo';

type Bindings = {
  DB: D1Database;
  LLM_PROVIDER: string;
};

const app = new Hono<{ Bindings: Bindings }>();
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

app.notFound((c) => c.json({ error: 'Rute tidak ditemukan.' }, 404));
app.onError((_error, c) => c.json({ error: 'Layanan sementara tidak tersedia.' }, 503));

export default app;

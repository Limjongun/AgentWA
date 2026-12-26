import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import type { WhatsAppConnectionStatus } from '../shared/whatsapp';
import type { ApiEnv } from './api';

const encoder = new TextEncoder();
const metaId = z.string().regex(/^\d{5,32}$/u);
const payload = z.object({
  object: z.literal('whatsapp_business_account'),
  entry: z.array(z.object({
    id: z.string(),
    changes: z.array(z.object({
      field: z.string(),
      value: z.object({
        messaging_product: z.string().optional(),
        metadata: z.object({ phone_number_id: z.string() }).optional(),
        messages: z.array(z.object({ id: z.string().min(1) })).optional(),
      }),
    })),
  })),
});

const receiptKind = 'whatsapp_connection_test';
const whatsapp = new Hono<ApiEnv>();

function connection(env: ApiEnv['Bindings']) {
  const workspaceId = env.META_WHATSAPP_TEST_WORKSPACE_ID;
  const accountId = env.META_WHATSAPP_BUSINESS_ACCOUNT_ID;
  const phoneId = env.META_WHATSAPP_PHONE_NUMBER_ID;
  const appSecret = env.META_WHATSAPP_APP_SECRET;
  if (!workspaceId || !accountId || !phoneId || !env.META_WHATSAPP_VERIFY_TOKEN || !appSecret ||
      !metaId.safeParse(accountId).success || !metaId.safeParse(phoneId).success) return null;
  return { workspaceId, accountId, phoneId, appSecret, eventKey: `whatsapp-connection:${accountId}:${phoneId}` };
}

async function hmacKey(secret: string) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function whatsappConnectionStatus(env: ApiEnv['Bindings'], workspaceId: string): Promise<WhatsAppConnectionStatus> {
  if (workspaceId !== env.META_WHATSAPP_TEST_WORKSPACE_ID) return { available: false };
  const test = connection(env);
  if (!test) return { available: true, configured: false, lastReceiptAt: null };
  const result = await env.DB.prepare(`SELECT received_at AS receivedAt FROM inbound_events
    WHERE tenant_id = ? AND event_key = ? AND event_kind = ?`).bind(workspaceId, test.eventKey, receiptKind)
    .first<{ receivedAt: string }>();
  return { available: true, configured: true, lastReceiptAt: result?.receivedAt ?? null };
}

whatsapp.get('/', async (c) => {
  const expected = c.env.META_WHATSAPP_VERIFY_TOKEN;
  if (!expected) return c.text('Webhook is not configured', 503);
  const token = c.req.query('hub.verify_token');
  const challenge = c.req.query('hub.challenge');
  if (c.req.query('hub.mode') !== 'subscribe' || !challenge || challenge.length > 256 || !token || token.length > 256) {
    return c.text('Invalid verification request', 403);
  }
  const key = await hmacKey(expected);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(expected));
  if (!await crypto.subtle.verify('HMAC', key, signature, encoder.encode(token))) return c.text('Invalid verification request', 403);
  return c.text(challenge);
});

whatsapp.post('/', bodyLimit({ maxSize: 128 * 1024, onError: (c) => c.text('Payload too large', 413) }), async (c) => {
  const test = connection(c.env);
  if (!test) return c.text('Webhook is not configured', 503);
  const signature = /^sha256=([\da-f]{64})$/iu.exec(c.req.header('x-hub-signature-256') ?? '')?.[1];
  if (!signature) return c.text('Invalid webhook signature', 401);
  const bytes = Uint8Array.from(signature.match(/../gu) ?? [], (pair) => Number.parseInt(pair, 16));
  const raw = await c.req.arrayBuffer();
  if (!await crypto.subtle.verify('HMAC', await hmacKey(test.appSecret), bytes, raw)) return c.text('Invalid webhook signature', 401);

  let data: unknown;
  try { data = JSON.parse(new TextDecoder().decode(raw)); }
  catch { return c.text('Invalid webhook payload', 400); }
  const parsed = payload.safeParse(data);
  if (!parsed.success) return c.text('OK');
  const received = parsed.data.entry.some((entry) => entry.id === test.accountId && entry.changes.some(({ field, value }) =>
    field === 'messages' && value.messaging_product === 'whatsapp' && value.metadata?.phone_number_id === test.phoneId &&
    Boolean(value.messages?.length)));
  if (received) {
    await c.env.DB.prepare(`INSERT INTO inbound_events (tenant_id, id, event_key, event_kind, state, received_at)
      SELECT id, ?, ?, ?, 'processed', ? FROM tenants WHERE id = ? AND status IN ('draft','active')
      ON CONFLICT(tenant_id, event_key) DO NOTHING`)
      .bind(crypto.randomUUID(), test.eventKey, receiptKind, new Date().toISOString(), test.workspaceId).run();
  }
  return c.text('OK');
});

export default whatsapp;

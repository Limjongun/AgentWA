import { Hono } from 'hono';
import { z } from 'zod';
import { ApiError, input, notFound, ownerOnly, type ApiEnv, type Workspace } from './api';
import { expiry, hash, opaqueToken, readIdentity } from './auth';
import { records } from './records';
import { answerFromCatalog, tenantAnswerData } from './replies';
import { OPEN_CODE_MODEL, chooseReference, openCodePreviewKey } from './opencode';
import { WORKERS_AI_MODEL, chooseWorkersAiReference, workersAiForPreview } from './workers-ai';
import { answerFromDrafts } from './draft-preview';
import { answerCustomerMessage } from './conversation';
import { whatsappConnectionStatus } from './whatsapp';
import type { PreviewConfiguration } from '../shared/catalog';

const workspaceFields = 't.id, t.slug, t.name, t.status, m.role';
const name = z.string().trim().min(2).max(100);
const workspaceInput = z.strictObject({
  name, slug: z.string().trim().min(3).max(48).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});
const profileInput = z.strictObject({
  name, description: z.string().trim().max(1000),
  contact: z.string().trim().max(120), hours: z.string().trim().max(180),
});
const inviteEmail = z.email().trim().toLowerCase().max(254);
const publicProfile = profileInput.omit({ name: true });
const workspaceRoutes = new Hono<ApiEnv>();

function previewConfiguration(env: ApiEnv['Bindings'], workspace: Workspace): PreviewConfiguration {
  if (workersAiForPreview(env, workspace)) return { model: WORKERS_AI_MODEL, engine: 'workers-ai' };
  if (openCodePreviewKey(env, workspace)) return { model: OPEN_CODE_MODEL, engine: 'deepseek' };
  return { model: null, engine: null };
}

workspaceRoutes.use('*', async (c, next) => {
  const identity = await readIdentity(c);
  if (!identity) throw new ApiError(401, 'session_required', 'Masuk untuk melanjutkan.');
  c.set('identity', identity);
  await next();
});

workspaceRoutes.get('/me', async (c) => {
  const identity = c.get('identity');
  const { results: workspaces } = await c.env.DB.prepare(`SELECT ${workspaceFields}
    FROM memberships m JOIN tenants t ON t.id = m.tenant_id
    WHERE m.user_id = ? AND t.status IN ('draft','active') AND t.id != 'demo-sablon'
    ORDER BY t.name, t.id`).bind(identity.id).all<Workspace>();
  return c.json({ identity, workspaces });
});

workspaceRoutes.post('/tenants', async (c) => {
  const data = await input(c, workspaceInput);
  const id = crypto.randomUUID();
  const db = c.env.DB;
  const [created] = await db.batch([
    db.prepare('INSERT INTO tenants(id, slug, name) VALUES (?, ?, ?) ON CONFLICT(slug) DO NOTHING')
      .bind(id, data.slug, data.name),
    db.prepare(`INSERT INTO memberships (tenant_id, user_id, role)
      SELECT id, ?, 'owner' FROM tenants WHERE id = ?`).bind(c.get('identity').id, id),
  ]);
  if (!created.meta.changes) throw new ApiError(409, 'slug_unavailable', 'Slug workspace tidak tersedia.');
  return c.json({ id, ...data, status: 'draft', role: 'owner' }, 201);
});

workspaceRoutes.post('/invites/accept', async (c) => {
  const { token } = await input(c, z.strictObject({ token: z.string().regex(/^[\w-]{43}$/) }));
  const identity = c.get('identity');
  const tokenHash = await hash(token);
  const now = new Date().toISOString();
  const db = c.env.DB;
  const available = `token_hash = ? AND email = ? AND expires_at > ? AND accepted_at IS NULL
    AND EXISTS (SELECT 1 FROM tenants t WHERE t.id = tenant_id AND t.status IN ('draft','active'))`;
  const [, accepted] = await db.batch<{ tenant_id: string }>([
    db.prepare(`INSERT INTO memberships(tenant_id, user_id, role)
      SELECT tenant_id, ?, 'agent' FROM workspace_invites WHERE ${available}
      ON CONFLICT(tenant_id, user_id) DO NOTHING`).bind(identity.id, tokenHash, identity.email, now),
    db.prepare(`UPDATE workspace_invites SET accepted_at = ? WHERE ${available} RETURNING tenant_id`)
      .bind(now, tokenHash, identity.email, now),
  ]);
  if (!accepted.results[0]) notFound();
  return c.json({ workspaceId: accepted.results[0].tenant_id });
});

const tenantRoutes = new Hono<ApiEnv>();
tenantRoutes.use('*', async (c, next) => {
  const workspace = await c.env.DB.prepare(`SELECT ${workspaceFields}
    FROM tenants t JOIN memberships m ON m.tenant_id = t.id
    WHERE t.id = ? AND m.user_id = ? AND t.status IN ('draft','active') AND t.id != 'demo-sablon'`)
    .bind(c.req.param('id'), c.get('identity').id).first<Workspace>();
  if (!workspace) notFound();
  c.set('workspace', workspace);
  await next();
});

tenantRoutes.get('/', (c) => c.json(c.get('workspace')));
tenantRoutes.get('/overview', async (c) => {
  ownerOnly(c);
  const workspace = c.get('workspace');
  const summary = await c.env.DB.prepare(`WITH product_counts AS (
      SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE active = 1) AS active
      FROM products WHERE tenant_id = ?1 AND deleted_at IS NULL
    ), faq_counts AS (
      SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE published = 0) AS draft,
        COUNT(*) FILTER (WHERE published = 1 AND visibility = 'public') AS public
      FROM knowledge_items WHERE tenant_id = ?1 AND kind = 'faq'
    )
    SELECT t.public_profile_json AS profile, p.total AS totalProducts, p.active AS activeProducts,
      f.total AS totalFaqs, f.draft AS draftFaqs, f.public AS publicFaqs,
      (SELECT COUNT(*) FROM memberships WHERE tenant_id = ?1) AS teamSize
    FROM tenants t CROSS JOIN product_counts p CROSS JOIN faq_counts f WHERE t.id = ?1`).bind(workspace.id)
    .first<{ profile: string; totalProducts: number; activeProducts: number;
      totalFaqs: number; draftFaqs: number; publicFaqs: number; teamSize: number }>();
  if (!summary) notFound();
  const profile = publicProfile.safeParse(JSON.parse(summary.profile));
  return c.json({
    profileReady: profile.success && Boolean(profile.data.contact),
    profileFields: {
      description: profile.success && Boolean(profile.data.description),
      contact: profile.success && Boolean(profile.data.contact),
      hours: profile.success && Boolean(profile.data.hours),
    },
    totalProducts: summary.totalProducts,
    activeProducts: summary.activeProducts,
    totalFaqs: summary.totalFaqs,
    draftFaqs: summary.draftFaqs,
    publicFaqs: summary.publicFaqs,
    teamSize: summary.teamSize,
    previewModel: previewConfiguration(c.env, workspace).model,
  });
});

tenantRoutes.get('/preview', (c) => {
  ownerOnly(c);
  return c.json(previewConfiguration(c.env, c.get('workspace')));
});

tenantRoutes.get('/whatsapp', async (c) => {
  ownerOnly(c);
  return c.json(await whatsappConnectionStatus(c.env, c.get('workspace').id));
});

tenantRoutes.post('/preview', async (c) => {
  ownerOnly(c);
  const { question, engine } = await input(c, z.strictObject({
    question: z.string().trim().min(1).max(400),
    engine: z.enum(['deepseek', 'workers-ai']).optional(),
  }));
  const workspace = c.get('workspace');
  if (engine === 'workers-ai') {
    const ai = workersAiForPreview(c.env, workspace);
    if (!ai) throw new ApiError(503, 'workers_ai_preview_unavailable', 'Uji Workers AI belum tersedia untuk workspace ini.');
    return c.json(await answerCustomerMessage(question, (message) =>
      answerFromDrafts(c.env.DB, workspace.id, (prompt, records) => chooseWorkersAiReference(ai, prompt, records), message)));
  }
  if (engine === 'deepseek') {
    const key = openCodePreviewKey(c.env, workspace);
    if (!key) throw new ApiError(503, 'opencode_preview_unavailable', 'Uji DeepSeek belum tersedia untuk workspace ini.');
    return c.json(await answerCustomerMessage(question, (message) =>
      answerFromDrafts(c.env.DB, workspace.id, (prompt, records) => chooseReference(key, prompt, records), message)));
  }
  return c.json(await answerCustomerMessage(question, (message) =>
    answerFromCatalog(message, tenantAnswerData(c.env.DB, workspace.id))));
});

tenantRoutes.get('/profile', async (c) => {
  ownerOnly(c);
  const { id, name: businessName } = c.get('workspace');
  const row = await c.env.DB.prepare('SELECT public_profile_json AS profile FROM tenants WHERE id = ?')
    .bind(id).first<{ profile: string }>();
  const data = publicProfile.safeParse(JSON.parse(row?.profile ?? '{}'));
  const profile = data.success ? data.data : { contact: '', hours: '', description: '' };
  return c.json({ name: businessName, ...profile });
});
tenantRoutes.patch('/profile', async (c) => {
  ownerOnly(c);
  const { name: businessName, ...profile } = await input(c, profileInput);
  await c.env.DB.prepare('UPDATE tenants SET name = ?, public_profile_json = ?, knowledge_version = knowledge_version + 1 WHERE id = ?')
    .bind(businessName, JSON.stringify(profile), c.get('workspace').id).run();
  return c.json({ name: businessName, ...profile });
});

tenantRoutes.get('/team', async (c) => {
  ownerOnly(c);
  const { results: members } = await c.env.DB.prepare(`SELECT u.id, u.email, m.role
    FROM memberships m JOIN users u ON u.id = m.user_id
    WHERE m.tenant_id = ? ORDER BY m.role DESC, u.email`).bind(c.get('workspace').id).all();
  return c.json({ members });
});

tenantRoutes.post('/invites', async (c) => {
  ownerOnly(c);
  const { email } = await input(c, z.strictObject({ email: inviteEmail }));
  const token = opaqueToken();
  const expiresAt = expiry(24 * 60 * 60);
  const tenantId = c.get('workspace').id;
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM workspace_invites WHERE tenant_id = ? AND email = ? AND accepted_at IS NULL').bind(tenantId, email),
    c.env.DB.prepare('DELETE FROM workspace_invites WHERE expires_at <= ?').bind(new Date().toISOString()),
    c.env.DB.prepare('INSERT INTO workspace_invites(token_hash, tenant_id, email, created_by, expires_at) VALUES (?, ?, ?, ?, ?)')
      .bind(await hash(token), tenantId, email, c.get('identity').id, expiresAt),
  ]);
  const url = new URL('/join', c.req.url);
  url.hash = token;
  return c.json({ url: url.href, expiresAt }, 201);
});

tenantRoutes.delete('/team/:userId', async (c) => {
  ownerOnly(c);
  const tenantId = c.get('workspace').id;
  const userId = c.req.param('userId');
  const [, result] = await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM workspace_invites WHERE tenant_id = ? AND accepted_at IS NULL AND email = (
      SELECT u.email FROM users u JOIN memberships m ON m.user_id = u.id
      WHERE m.tenant_id = ? AND m.user_id = ? AND m.role = 'agent'
    )`).bind(tenantId, tenantId, userId),
    c.env.DB.prepare("DELETE FROM memberships WHERE tenant_id = ? AND user_id = ? AND role = 'agent'").bind(tenantId, userId),
  ]);
  if (!result.meta.changes) notFound();
  return c.body(null, 204);
});

tenantRoutes.route('/', records);
workspaceRoutes.route('/tenants/:id', tenantRoutes);
export default workspaceRoutes;

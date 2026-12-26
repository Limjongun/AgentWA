import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const directory = mkdtempSync(join(tmpdir(), 'agentwa-isolation-'));
const cli = resolve('node_modules/wrangler/bin/wrangler.js');
const env = { ...process.env, WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false' };
const build = (...args) => [cli, ...args, '--persist-to', directory];
const tokens = Object.fromEntries(['owner-a', 'owner-b', 'agent', 'expired'].map((id) => [id, randomBytes(32).toString('base64url')]));
const whatsapp = {
  workspace: 'whatsapp-test-workspace', accountId: '1234567890', phoneId: '2345678901',
  verifyToken: 'test-only-token', appSecret: 'test-only-secret',
};
let worker;
let output = '';

function wrangler(...args) {
  const result = spawnSync(process.execPath, build(...args), { env, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr + result.stdout);
}

try {
  wrangler('d1', 'migrations', 'apply', 'DB', '--local');
  const fixtures = join(directory, 'fixtures.sql');
  writeFileSync(fixtures, Object.entries(tokens).map(([id, token]) => {
    const hash = createHash('sha256').update(token).digest('base64url');
    const expires = new Date(Date.now() + (id === 'expired' ? -3600 : 3600) * 1000).toISOString();
    return `INSERT INTO users(id, auth_issuer, auth_subject, email)
      VALUES ('${id}', 'test', '${id}', '${id}@example.test');
      INSERT INTO sessions(token_hash, user_id, expires_at) VALUES ('${hash}', '${id}', '${expires}');`;
  }).join('\n') + `
    INSERT INTO tenants(id, slug, name) VALUES ('${whatsapp.workspace}', 'whatsapp-test', 'WhatsApp Test');
    INSERT INTO memberships VALUES ('${whatsapp.workspace}', 'owner-a', 'owner'), ('${whatsapp.workspace}', 'agent', 'agent');`);
  wrangler('d1', 'execute', 'DB', '--local', '--file', fixtures);

  const port = await new Promise((done) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });
  const origin = 'http://127.0.0.1:' + port;
  worker = spawn(process.execPath, build('dev', '--ip', '127.0.0.1', '--port', String(port),
    '--var', 'OIDC_CLIENT_ID:test.apps.googleusercontent.com', '--var', 'OIDC_CLIENT_SECRET:local-test-placeholder',
    '--var', 'META_WHATSAPP_TEST_WORKSPACE_ID:' + whatsapp.workspace,
    '--var', 'META_WHATSAPP_BUSINESS_ACCOUNT_ID:' + whatsapp.accountId,
    '--var', 'META_WHATSAPP_PHONE_NUMBER_ID:' + whatsapp.phoneId,
    '--var', 'META_WHATSAPP_VERIFY_TOKEN:' + whatsapp.verifyToken,
    '--var', 'META_WHATSAPP_APP_SECRET:' + whatsapp.appSecret),
    { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const collect = (data) => { output = (output + data).slice(-10000); };
  worker.stdout.on('data', collect);
  worker.stderr.on('data', collect);
  let ready = false;
  for (let attempt = 0; attempt < 50 && worker.exitCode === null; attempt++) {
    const response = await fetch(origin + '/healthz', { signal: AbortSignal.timeout(1000) }).catch(() => null);
    if (response?.ok) { ready = true; break; }
    await delay(300);
  }
  assert.ok(ready, 'Local Worker with isolated D1 started');

  let checks = 0;
  async function request(user, method, path, expected, data, requestOrigin = origin, cookie) {
    const headers = new Headers({ origin: requestOrigin });
    if (user) headers.set('Cookie', '__Host-agentwa=' + tokens[user]);
    if (cookie) headers.set('Cookie', cookie);
    if (data !== undefined) headers.set('Content-Type', 'application/json');
    const response = await fetch(origin + '/api/v1' + path, {
      method, headers, body: data === undefined ? undefined : JSON.stringify(data),
      redirect: 'manual', signal: AbortSignal.timeout(10000),
    });
    const body = (response.headers.get('Content-Type') ?? '').includes('application/json') ? await response.json() : null;
    assert.equal(response.status, expected, method + ' ' + path + ' for ' + user + ': ' + JSON.stringify(body));
    assert.ok(response.headers.get('X-Request-ID'), path + ' request correlation');
    if (expected >= 400) assert.ok(body.error && body.code && body.requestId, path + ' error envelope');
    checks++;
    return { body, response };
  }
  const A = 'owner-a';
  const B = 'owner-b';
  const agent = 'agent';

  const connectionPath = '/tenants/' + whatsapp.workspace + '/whatsapp';
  const webhook = origin + '/api/webhooks/whatsapp';
  await request(null, 'GET', connectionPath, 401);
  await request(B, 'GET', connectionPath, 404);
  await request(agent, 'GET', connectionPath, 403);
  assert.deepEqual((await request(A, 'GET', connectionPath, 200)).body,
    { available: true, configured: true, lastReceiptAt: null });

  for (const [verifyToken, status] of [[whatsapp.verifyToken, 200], ['wrong-token', 403]]) {
    const query = new URLSearchParams({
      'hub.mode': 'subscribe', 'hub.verify_token': verifyToken, 'hub.challenge': '00123456',
    });
    const response = await fetch(webhook + '?' + query);
    assert.equal(response.status, status);
    if (response.ok) assert.equal(await response.text(), '00123456');
    checks++;
  }

  function event(accountId, phoneId, kind = 'messages') {
    return JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: accountId, changes: [{
      field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: phoneId },
        [kind]: [{ id: 'wamid.local-test', from: '6280000000000', text: { body: 'Hai' } }] },
    }] }] }, null, 2);
  }
  const signed = (body) => 'sha256=' + createHmac('sha256', whatsapp.appSecret).update(body).digest('hex');
  async function deliver(body, status, signature = signed(body)) {
    const response = await fetch(webhook, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': signature }, body,
    });
    assert.equal(response.status, status, await response.text());
    checks++;
  }
  const valid = event(whatsapp.accountId, whatsapp.phoneId);
  await deliver(valid, 401, '');
  await deliver(valid.replace('Hai', 'Halo'), 401, signed(valid));
  await deliver('{', 400);
  await deliver(' '.repeat(128 * 1024 + 1), 413);
  await deliver(event(whatsapp.accountId, '3456789012'), 200);
  await deliver(event('3456789012', whatsapp.phoneId), 200);
  await deliver(event(whatsapp.accountId, whatsapp.phoneId, 'statuses'), 200);
  assert.equal((await request(A, 'GET', connectionPath, 200)).body.lastReceiptAt, null);
  await deliver(valid, 200);
  const firstReceipt = (await request(A, 'GET', connectionPath, 200)).body.lastReceiptAt;
  assert.ok(Number.isFinite(Date.parse(firstReceipt)));
  await deliver(valid, 200);
  assert.equal((await request(A, 'GET', connectionPath, 200)).body.lastReceiptAt, firstReceipt);

  await request(null, 'GET', '/me', 401);
  await request('expired', 'GET', '/me', 401);
  await request(null, 'GET', '/auth/status', 200);
  const { response: login } = await request(null, 'GET', '/auth/google', 302);
  const oauth = new URL(login.headers.get('location'));
  const state = oauth.searchParams.get('state');
  assert.equal(oauth.origin, 'https://accounts.google.com');
  assert.equal(oauth.searchParams.get('redirect_uri'), origin + '/api/v1/auth/google/callback');
  assert.equal(oauth.searchParams.get('prompt'), 'select_account');
  assert.equal(oauth.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(oauth.searchParams.get('nonce'));
  const oidcCookie = login.headers.get('Set-Cookie').split(';')[0];
  assert.match(login.headers.get('Set-Cookie'), /HttpOnly/i);
  assert.match(login.headers.get('Set-Cookie'), /Secure/i);
  await request(null, 'GET', '/auth/google/callback?error=access_denied&state=invalid', 302, undefined, origin, oidcCookie);
  const callback = '/auth/google/callback?error=access_denied&state=' + encodeURIComponent(state);
  const { response: cancelled } = await request(null, 'GET', callback, 302, undefined, origin, oidcCookie);
  assert.equal(cancelled.headers.get('location'), '/login?error=oauth');
  await request(null, 'GET', callback, 302, undefined, origin, oidcCookie);

  const { body: workspaceA } = await request(A, 'POST', '/tenants', 201, { name: 'Tenant Alpha', slug: 'tenant-alpha' });
  const { body: workspaceB } = await request(B, 'POST', '/tenants', 201, { name: 'Tenant Beta', slug: 'tenant-beta' });
  await request(A, 'POST', '/tenants', 409, { name: 'Conflicting slug', slug: 'tenant-beta' });
  await request(A, 'POST', '/tenants', 403, { name: 'Blocked', slug: 'blocked' }, 'https://unrelated.example');
  const alpha = '/tenants/' + workspaceA.id;
  const beta = '/tenants/' + workspaceB.id;
  assert.deepEqual((await request(A, 'GET', alpha + '/overview', 200)).body, {
    profileReady: false, profileFields: { description: false, contact: false, hours: false },
    totalProducts: 0, activeProducts: 0, totalFaqs: 0, draftFaqs: 0, publicFaqs: 0,
    teamSize: 1, previewModel: null,
  });
  await request(A, 'GET', beta + '/overview', 404);
  await request(A, 'POST', beta + '/preview', 404, { question: 'Beta FAQ' });
  await request(A, 'POST', beta + '/preview', 404, { question: 'Hai' });
  assert.deepEqual((await request(A, 'GET', alpha + '/preview', 200)).body, { model: null, engine: null });
  await request(A, 'POST', alpha + '/preview', 503, { question: 'Alpha FAQ', engine: 'deepseek' });
  await request(A, 'POST', alpha + '/preview', 503, { question: 'Alpha FAQ', engine: 'workers-ai' });
  assert.deepEqual((await request(A, 'POST', alpha + '/preview', 200, { question: 'Hai' })).body, {
    text: 'Halo! Ada yang bisa saya bantu?',
  });
  assert.deepEqual((await request(A, 'GET', alpha + '/whatsapp', 200)).body, { available: false });
  assert.equal((await request(A, 'GET', '/me', 200)).body.workspaces.length, 2);
  assert.equal((await request(B, 'GET', '/me', 200)).body.workspaces[0].id, workspaceB.id);

  const product = { sku: 'SAME-SKU', name: 'Alpha catalog', basePrice: 65000, aliases: ['alpha alias'], priceTiers: [{ minQty: 100, unitPrice: 59000 }] };
  const faq = { title: 'Alpha FAQ', body: 'Private Alpha answer.' };
  const { body: aProduct } = await request(A, 'POST', alpha + '/products', 201, product);
  const { body: bProduct } = await request(B, 'POST', beta + '/products', 201, { ...product, name: 'Beta catalog', aliases: ['beta alias'] });
  const { body: aFaq } = await request(A, 'POST', alpha + '/knowledge', 201, faq);
  const { body: bFaq } = await request(B, 'POST', beta + '/knowledge', 201, { ...faq, title: 'Beta FAQ' });
  assert.equal(aProduct.active, false);
  assert.equal(aFaq.published, false);
  assert.equal(aFaq.visibility, 'internal');
  const { body: draftSummary } = await request(A, 'GET', alpha + '/overview', 200);
  assert.equal(draftSummary.totalProducts, 1);
  assert.equal(draftSummary.activeProducts, 0);
  assert.equal(draftSummary.totalFaqs, 1);
  assert.equal(draftSummary.draftFaqs, 1);

  for (const [resource, foreignId, validData] of [['products', bProduct.id, product], ['knowledge', bFaq.id, faq]]) {
    await request(A, 'GET', beta + '/' + resource, 404);
    await request(A, 'POST', beta + '/' + resource, 404, validData);
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      for (const target of [alpha, beta]) {
        await request(A, method, target + '/' + resource + '/' + foreignId, 404, method === 'PATCH' ? validData : undefined);
      }
    }
  }
  await request(A, 'GET', beta + '/profile', 404);
  await request(A, 'POST', beta + '/invites', 404, { email: 'agent@example.test' });
  await request(A, 'GET', '/tenants/demo-sablon/products', 404);
  assert.equal((await request(A, 'GET', alpha + '/products', 200)).body.items[0].id, aProduct.id);
  assert.equal((await request(B, 'GET', beta + '/knowledge', 200)).body.items[0].id, bFaq.id);
  assert.deepEqual((await request(B, 'GET', beta + '/products/' + bProduct.id, 200)).body.aliases, ['beta alias']);
  await request(A, 'POST', alpha + '/products', 409, product);
  await request(A, 'POST', alpha + '/products', 400, { ...product, tenantId: workspaceB.id });
  await request(A, 'POST', alpha + '/products', 400, { ...product, priceTiers: [...product.priceTiers, ...product.priceTiers] });
  const changed = await request(A, 'PATCH', alpha + '/products/' + aProduct.id, 200, {
    basePrice: null, active: true, aliases: ['new alias'], priceTiers: [{ minQty: 12, unitPrice: 45000 }],
  });
  assert.equal(changed.body.basePrice, null);
  assert.deepEqual(changed.body.priceTiers, [{ minQty: 12, unitPrice: 45000 }]);
  assert.deepEqual(changed.body.aliases, ['new alias']);
  const published = await request(A, 'PATCH', alpha + '/knowledge/' + aFaq.id, 200, { published: true, visibility: 'public' });
  assert.equal(published.body.published, true);
  await request(B, 'PATCH', beta + '/knowledge/' + bFaq.id, 200, { published: true, visibility: 'public', body: 'Beta answer only.' });
  await request(B, 'PATCH', beta + '/products/' + bProduct.id, 200, { active: true, basePrice: 75000 });
  const privateFaq = await request(A, 'POST', alpha + '/knowledge', 201, { title: 'Catatan internal', body: 'Jangan tampilkan', visibility: 'internal', published: true });
  assert.equal(privateFaq.body.published, true);
  assert.deepEqual((await request(A, 'GET', alpha + '/overview', 200)).body, {
    profileReady: false, profileFields: { description: false, contact: false, hours: false },
    totalProducts: 1, activeProducts: 1, totalFaqs: 2, draftFaqs: 0, publicFaqs: 1,
    teamSize: 1, previewModel: null,
  });
  async function preview(user, tenant, question) {
    return (await request(user, 'POST', tenant + '/preview', 200, { question })).body;
  }
  assert.equal((await preview(A, alpha, 'Alpha FAQ?')).source.id, aFaq.id);
  assert.equal((await preview(A, alpha, 'Catatan internal')).source, undefined);
  assert.equal((await preview(A, alpha, 'Beta FAQ?')).source, undefined);
  const quoteA = await preview(A, alpha, 'Harga 25 pcs SAME-SKU?');
  assert.equal(quoteA.source.id, aProduct.id);
  assert.match(quoteA.text, /Rp1\.125\.000/);
  const quoteB = await preview(B, beta, 'Harga 25 pcs SAME-SKU?');
  assert.equal(quoteB.source.id, bProduct.id);
  assert.match(quoteB.text, /Rp1\.875\.000/);
  assert.equal((await preview(B, beta, 'Harga 25 pcs new alias?')).source, undefined);
  await request(A, 'GET', alpha + '/knowledge/' + aFaq.id, 200);
  await request(A, 'PATCH', alpha + '/profile', 200, { name: 'Alpha Baru', contact: '', hours: '', description: '' });
  assert.equal((await request(A, 'GET', alpha + '/profile', 200)).body.name, 'Alpha Baru');

  async function invite(owner, tenant, email) {
    const { body } = await request(owner, 'POST', tenant + '/invites', 201, { email });
    return { token: new URL(body.url).hash.slice(1) };
  }
  const invitation = await invite(A, alpha, 'agent@example.test');
  await request(B, 'POST', '/invites/accept', 404, invitation);
  await request(agent, 'POST', '/invites/accept', 200, invitation);
  await request(agent, 'POST', '/invites/accept', 404, invitation);
  await request(A, 'POST', '/invites/accept', 200, await invite(B, beta, 'owner-a@example.test'));
  const { body: me } = await request(A, 'GET', '/me', 200);
  assert.deepEqual(new Map(me.workspaces.map(({ id, role }) => [id, role])), new Map([
    [workspaceA.id, 'owner'], [workspaceB.id, 'agent'], [whatsapp.workspace, 'owner'],
  ]));
  await request(A, 'GET', beta + '/products', 403);
  await request(agent, 'GET', alpha, 200);
  await request(agent, 'GET', alpha + '/profile', 403);
  await request(agent, 'GET', alpha + '/overview', 403);
  await request(agent, 'GET', alpha + '/preview', 403);
  await request(agent, 'POST', alpha + '/preview', 403, { question: 'Alpha FAQ', engine: 'deepseek' });
  await request(agent, 'POST', alpha + '/preview', 403, { question: 'Alpha FAQ', engine: 'workers-ai' });
  await request(agent, 'POST', alpha + '/preview', 403, { question: 'Alpha FAQ' });
  for (const [resource, localId, validData] of [['products', aProduct.id, product], ['knowledge', aFaq.id, faq]]) {
    await request(agent, 'GET', alpha + '/' + resource, 403);
    await request(agent, 'POST', alpha + '/' + resource, 403, validData);
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      await request(agent, method, alpha + '/' + resource + '/' + localId, 403, method === 'PATCH' ? validData : undefined);
    }
  }
  await request(agent, 'GET', alpha + '/team', 403);
  await request(A, 'GET', alpha + '/team', 200);
  const pending = await invite(A, alpha, 'agent@example.test');
  await request(A, 'DELETE', alpha + '/team/agent', 204);
  await request(agent, 'POST', '/invites/accept', 404, pending);
  await request(agent, 'GET', alpha, 404);
  await request(A, 'DELETE', alpha + '/products/' + aProduct.id, 204);
  await request(A, 'GET', alpha + '/products/' + aProduct.id, 404);
  await request(A, 'DELETE', alpha + '/knowledge/' + aFaq.id, 204);
  await request(A, 'GET', alpha + '/knowledge/' + aFaq.id, 404);
  await request(B, 'GET', beta + '/products/' + bProduct.id, 200);
  await request(B, 'GET', beta + '/knowledge/' + bFaq.id, 200);
  assert.equal((await preview(A, alpha, 'Harga 25 pcs SAME-SKU?')).source, undefined);
  assert.equal((await preview(A, alpha, 'Alpha FAQ?')).source, undefined);
  const demo = await fetch(origin + '/api/demo');
  assert.equal(demo.status, 410);
  const { response: logout } = await request(A, 'POST', '/auth/logout', 200);
  assert.match(logout.headers.get('Set-Cookie'), /Max-Age=0/i);
  await request(A, 'GET', '/me', 401);
  console.log(`Workspace isolation passed: ${checks} HTTP checks against Worker and isolated D1.`);
} catch (error) {
  console.error(output);
  throw error;
} finally {
  if (worker?.exitCode === null) {
    worker.kill('SIGTERM');
    await Promise.race([new Promise((done) => worker.once('exit', done)), delay(2500)]);
  }
  rmSync(directory, { recursive: true, force: true });
}

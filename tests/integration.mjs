import assert from 'node:assert/strict';

const base = process.env.AGENTWA_TEST_URL ?? 'http://127.0.0.1:8787';
async function json(path, options, status = 200) {
  const response = await fetch(base + path, options);
  assert.equal(response.status, status, path);
  assert.match(response.headers.get('content-type') ?? '', /application\/json/);
  return response.json();
}

assert.equal((await json('/healthz')).status, 'ok');
assert.equal(typeof (await json('/api/v1/auth/status')).googleEnabled, 'boolean');
await json('/api/v1/me', undefined, 401);
await json('/api/v1/tenants/unauthenticated/overview', undefined, 401);
await json('/api/demo', undefined, 410);
await json('/api/demo/chat', { method: 'POST' }, 410);
await json('/api/not-a-route', { headers: { 'Sec-Fetch-Mode': 'navigate' } }, 404);
for (const path of ['/', '/login', '/register', '/workspaces', '/app/sablon-jaya', '/c/sablon-jaya']) {
  const response = await fetch(base + path, { headers: { 'Sec-Fetch-Mode': 'navigate' } });
  assert.equal(response.status, 200, path);
  assert.match(await response.text(), /<div id="root">/);
}
console.log('Workers health, auth, retired public demo and SPA routes passed.');

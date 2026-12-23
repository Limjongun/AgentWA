import assert from 'node:assert/strict';

const base = process.env.AGENTWA_TEST_URL ?? 'http://127.0.0.1:8787';
async function json(path, options, status = 200) {
  const response = await fetch(base + path, options);
  assert.equal(response.status, status, path);
  assert.match(response.headers.get('content-type') ?? '', /application\/json/);
  return response.json();
}

function ask(message, extra = {}) {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message, ...extra }),
  };
}

assert.equal((await json('/healthz')).status, 'ok');
const demo = await json('/api/demo');
assert.equal(demo.business.name, 'Sablon Jaya');
assert.equal(demo.products.length, 3);
assert.equal(demo.faqs.length, 3);
const answer = await json('/api/demo/chat', ask('Berapa harga 25 kaos 30s?', { tenant_id: 'demo-other' }));
assert.equal(answer.evidenceId, 'ts30');
assert.match(answer.text, /Rp1\.625\.000/);
assert.match((await json('/api/demo/chat', ask('Berapa harga 100 kaos 30s?'))).text, /Rp5\.900\.000/);
assert.equal((await json('/api/demo/chat', ask('Berapa lama pengerjaannya?'))).source, 'faq');
assert.equal((await json('/api/demo/chat', ask('Bisa diskon?'))).source, 'handoff');
await json('/api/demo/chat', ask(''), 400);
await json('/api/demo/chat', ask('x'.repeat(4100)), 413);
await json('/api/demo/chat', { method: 'POST', body: 'abc' }, 415);
await json('/api/not-a-route', { headers: { 'Sec-Fetch-Mode': 'navigate' } }, 404);
for (const path of ['/', '/app/sablon-jaya', '/app/sablon-jaya/playground', '/c/sablon-jaya']) {
  const response = await fetch(base + path, { headers: { 'Sec-Fetch-Mode': 'navigate' } });
  assert.equal(response.status, 200, path);
  assert.match(await response.text(), /<div id="root">/);
}
console.log('Workers API, D1, request validation, and SPA routes passed.');

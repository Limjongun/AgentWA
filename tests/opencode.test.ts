import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError, type ApiEnv, type Workspace } from '../src/worker/api';
import { OPEN_CODE_MODEL, chooseReference, openCodePreviewKey } from '../src/worker/opencode';

test('OpenCode preview opens only for the owner of the configured draft workspace', () => {
  const workspace: Workspace = { id: 'alpha', slug: 'alpha', name: 'Alpha', role: 'owner', status: 'draft' };
  const bindings = {
    DB: {} as ApiEnv['Bindings']['DB'],
    OPENCODE_API_KEY: 'test-key',
    OPENCODE_PREVIEW_WORKSPACE_ID: 'alpha',
  };
  assert.equal(openCodePreviewKey(bindings, workspace), 'test-key');
  assert.equal(openCodePreviewKey(bindings, { ...workspace, id: 'beta' }), undefined);
  assert.equal(openCodePreviewKey(bindings, { ...workspace, role: 'agent' }), undefined);
  assert.equal(openCodePreviewKey(bindings, { ...workspace, status: 'active' }), undefined);
  assert.equal(openCodePreviewKey({ ...bindings, OPENCODE_API_KEY: undefined }, workspace), undefined);
});

test('OpenCode selects an indexed source via the configured model and endpoint', async () => {
  const transport: typeof fetch = async (input, init) => {
    assert.equal(input, 'https://opencode.ai/inference/openai/v1/chat/completions');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer test-key');
    assert.equal(init?.redirect, 'error');
    const payload = JSON.parse(String(init?.body));
    assert.equal(payload.model, OPEN_CODE_MODEL);
    assert.deepEqual(JSON.parse(payload.messages[1].content), {
      question: 'Berapa total 100 lembar?',
      references: [{ index: 0, title: 'Label inventaris', sku: 'LABEL' }],
    });
    return Response.json({ choices: [{ message: { content: '{"action":"quote","reference":0,"quantity":100}' } }] });
  };

  assert.deepEqual(
    await chooseReference('test-key', 'Berapa total 100 lembar?', [{ title: 'Label inventaris', sku: 'LABEL' }], transport),
    { action: 'quote', reference: 0, quantity: 100 },
  );
});

test('billing failures and invalid model outputs return safe errors', async () => {
  await assert.rejects(
    chooseReference('test-key', 'Pertanyaan', [], async () => new Response('provider details', { status: 402 })),
    (error) => error instanceof ApiError && error.code === 'opencode_balance_required',
  );
  await assert.rejects(
    chooseReference('test-key', 'Pertanyaan', [], async () => Response.json({
      choices: [{ message: { content: '{"action":"quote","reference":0,"quantity":-10}' } }],
    })),
    (error) => error instanceof ApiError && error.code === 'opencode_unavailable',
  );
});

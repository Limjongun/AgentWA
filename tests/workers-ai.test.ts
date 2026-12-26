import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError, type ApiEnv, type Workspace } from '../src/worker/api';
import { WORKERS_AI_MODEL, chooseWorkersAiReference, workersAiForPreview } from '../src/worker/workers-ai';

test('Workers AI is limited to the owner of the configured draft workspace', () => {
  const workspace: Workspace = { id: 'alpha', slug: 'alpha', name: 'Alpha', role: 'owner', status: 'draft' };
  const ai = {} as NonNullable<ApiEnv['Bindings']['AI']>;
  const env = { DB: {} as ApiEnv['Bindings']['DB'], AI: ai, WORKERS_AI_PREVIEW_WORKSPACE_ID: workspace.id };
  assert.equal(workersAiForPreview(env, workspace), ai);
  assert.equal(workersAiForPreview(env, { ...workspace, id: 'beta' }), undefined);
  assert.equal(workersAiForPreview(env, { ...workspace, status: 'active' }), undefined);
  assert.equal(workersAiForPreview(env, { ...workspace, role: 'agent' }), undefined);
  assert.equal(workersAiForPreview({ ...env, AI: undefined }, workspace), undefined);
});

test('Workers AI uses Gemma without reasoning and returns a validated reference', async (t) => {
  const run = t.mock.fn(async () => ({
    choices: [{ message: { content: '{"action":"quote","reference":0,"quantity":100}' } }],
  }));
  const ai = { run } as unknown as Pick<NonNullable<ApiEnv['Bindings']['AI']>, 'run'>;
  const selection = await chooseWorkersAiReference(ai, 'Harga 100 lembar?', [{ title: 'Label QR', sku: 'QR' }]);
  assert.deepEqual(selection, { action: 'quote', reference: 0, quantity: 100 });
  const [model, input] = run.mock.calls[0].arguments as unknown as [
    string, { messages: { content: string }[]; chat_template_kwargs: object; max_completion_tokens: number },
  ];
  assert.equal(model, WORKERS_AI_MODEL);
  assert.deepEqual(input.chat_template_kwargs, { enable_thinking: false });
  assert.equal(input.max_completion_tokens, 160);
  assert.deepEqual(JSON.parse(input.messages[1].content), {
    question: 'Harga 100 lembar?', references: [{ index: 0, title: 'Label QR', sku: 'QR' }],
  });
});

test('invalid Workers AI responses yield a safe error', async () => {
  const ai = {
    run: async () => ({ choices: [{ message: { content: '{"action":"details","reference":-1}' } }] }),
  } as unknown as Pick<NonNullable<ApiEnv['Bindings']['AI']>, 'run'>;
  await assert.rejects(chooseWorkersAiReference(ai, 'Pertanyaan', []),
    (error) => error instanceof ApiError && error.code === 'workers_ai_unavailable');
});

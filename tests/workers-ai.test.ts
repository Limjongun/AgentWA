import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError, type ApiEnv, type Workspace } from '../src/worker/api';
import { WORKERS_AI_MODEL, chooseWorkersAiReference, workersAiForPreview } from '../src/worker/workers-ai';
import { answerFromDrafts } from '../src/worker/draft-preview';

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

test('clarifies matching label sizes without including a different product type or guessing a price', async () => {
  const products = ['Label Inventaris QR 40 × 20 mm', 'Label Inventaris QR 50 × 30 mm', 'Tag Aset Aluminium QR']
    .map((name, index) => ({ id: String(index), sku: `SKU-${index}`, name, aliases: '' }));
  const db = {
    prepare: (sql: string) => ({ bind: () => ({
      all: async () => ({ results: sql.includes('FROM products') ? products : [] }),
    }) }),
  } as unknown as ApiEnv['Bindings']['DB'];
  const question = 'berapa harga 100 label QR?';
  const clarification = { text: 'Maksudnya Label Inventaris QR 40 × 20 mm atau Label Inventaris QR 50 × 30 mm?' };
  assert.deepEqual(await answerFromDrafts(db, 'alpha', async () => ({ action: 'clarify', references: [2, 1, 0] }), question), clarification);
  assert.deepEqual(await answerFromDrafts(db, 'alpha', async () => ({ action: 'quote', reference: 0, quantity: 100 }), question), clarification);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { answerFromCatalog, type AnswerData } from '../src/worker/replies';

const data: AnswerData = {
  async faqs(question) {
    return question === 'apa jam buka' ? [{ id: 'hours', title: 'Apa jam buka?', body: '09.00–17.00 WIB.' }] : [];
  },
  async products(question) {
    return ['kaos 30s', 'kaos 24s'].filter((name) => question.includes(name))
      .map((name) => ({ id: name, name, variant: '' }));
  },
  async quote(_, quantity) { return { basePrice: 65_000, minimum: 12, tierPrice: quantity >= 100 ? 59_000 : null }; },
};

test('uses the base price or an applicable tier and enforces the order minimum', async () => {
  for (const [quantity, total] of [[25, '1.625.000'], [99, '6.435.000'], [100, '5.900.000']] as const) {
    const result = await answerFromCatalog(`Berapa harga ${quantity} kaos 30s?`, data);
    assert.equal(result.source?.type, 'product');
    assert.ok(result.text.includes(total));
  }
  assert.match((await answerFromCatalog('Harga 6 kaos 30s?', data)).text, /12 pcs/);
});

test('requests clarification if the quantity or product is ambiguous', async () => {
  for (const question of ['Harga kaos?', 'Harga kaos 30s atau kaos 24s?', 'Harga 1.000 kaos 30s?', 'Harga 2,5 kaos 30s?', 'Harga 20–25 kaos 30s?', 'Harga -25 kaos 30s?']) {
    assert.equal((await answerFromCatalog(question, data)).source, undefined, question);
  }
});

test('resolves the actual FAQ and gives no unsupported answers', async () => {
  assert.deepEqual(await answerFromCatalog('Apa jam buka?', data), {
    text: '09.00–17.00 WIB.', source: { type: 'faq', id: 'hours', name: 'Apa jam buka?' },
  });
  for (const question of ['Apakah ada diskon khusus?', 'Stok 25 kaos 30s berapa?', 'Bisa jadwalkan kunjungan?']) {
    assert.equal((await answerFromCatalog(question, data)).source, undefined, question);
  }
});

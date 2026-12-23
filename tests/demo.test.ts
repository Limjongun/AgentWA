import assert from 'node:assert/strict';
import test from 'node:test';
import { mockReply, type DemoCatalog } from '../src/worker/demo';

const catalog: DemoCatalog = {
  async aliases() { return [{ productId: 'ts30', alias: '30s' }, { productId: 'ts24', alias: '24s' }]; },
  async lookupFaq(id) { return { id, title: 'FAQ', body: 'Jam operasional 09.00–17.00 WIB.' }; },
  async quote(id, qty) {
    return { id, sku: 'TS-30S', name: 'Kaos 30s', variant: '30s', basePrice: 65000, minOrder: 12, tierPrice: qty >= 100 ? 59000 : null };
  },
};

test('quotes the exact base price and tier boundary', async () => {
  for (const [quantity, total] of [[25, '1.625.000'], [99, '6.435.000'], [100, '5.900.000']] as const) {
    const answer = await mockReply(`Berapa harga ${quantity} kaos 30s?`, catalog);
    assert.equal(answer.source, 'catalog');
    assert.match(answer.text, new RegExp(total.replaceAll('.', '\\.')));
  }
});

test('enforces minimum units and clarifies ambiguous products or quantity', async () => {
  const answer = await mockReply('Harga 6 kaos 30s?', catalog);
  assert.match(answer.text, /12 pcs/);
  for (const question of ['Harga kaos?', 'Harga kaos 30s atau 24s?', 'Harga 1.000 kaos 30s?', 'Harga 2,5 kaos 30s?', 'Harga 20–25 kaos 30s?', 'Harga -25 kaos 30s?']) {
    assert.equal((await mockReply(question, catalog)).source, 'clarification', question);
  }
});

test('answers an FAQ and hands off unsupported requests', async () => {
  assert.equal((await mockReply('Kapan jam operasionalnya?', catalog)).evidenceId, 'hours');
  for (const question of ['Apakah ada diskon khusus?', 'Stok 25 kaos 30s berapa?', 'Bisa jadwalkan kunjungan?', 'Berapa lama pengerjaan dan jam buka?']) {
    assert.equal((await mockReply(question, catalog)).source, 'handoff', question);
  }
});

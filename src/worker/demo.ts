import type { D1Database } from "@cloudflare/workers-types";
import { rupiah, type DemoData, type DemoReply, type Faq, type Product } from '../shared/demo';

const DEMO_TENANT = 'demo-sablon';
const FAQ_MATCHES = [
  { id: 'timeline', pattern: /berapa lama|estimasi pengerjaan|lama produksi|selesai kapan|kapan selesai/ },
  { id: 'hours', pattern: /jam operasional|jam buka|sampai jam|buka jam|hari apa.*buka/ },
  { id: 'payment', pattern: /cara memesan|cara pesan|cara order|bagaimana.*pesan/ },
];
const HANDOFF: DemoReply = {
  text: 'Informasinya belum tersedia di katalog atau FAQ demo, Kak. Untuk bisnis aktif, pertanyaan seperti ini diteruskan ke admin.',
  source: 'handoff',
};

export type Alias = { productId: string; alias: string };
export type DemoCatalog = {
  lookupFaq(id: string): Promise<Faq | null>;
  aliases(): Promise<Alias[]>;
  quote(productId: string, quantity: number): Promise<(Product & { tierPrice: number | null }) | null>;
};

export async function mockReply(message: string, catalog: DemoCatalog): Promise<DemoReply> {
  const question = message.toLowerCase().replace(/\s+/g, ' ').trim();
  if (/\b(diskon|nego|komplain|refund|retur|stok|stock|ongkir|kirim|ready)\b/.test(question)) return HANDOFF;

  const faqMatches = FAQ_MATCHES.filter(({ pattern }) => pattern.test(question));
  const asksPrice = /\b(harga|berapa|biaya|total)\b/.test(question) &&
    (faqMatches.length === 0 || /\b(harga|biaya|total)\b/.test(question));
  if (faqMatches.length > 1 || (asksPrice && faqMatches.length === 1)) return HANDOFF;
  if (faqMatches.length === 1) {
    const faq = await catalog.lookupFaq(faqMatches[0].id);
    return faq ? { text: faq.body, source: 'faq', evidenceId: faq.id } : HANDOFF;
  }
  if (!asksPrice) return HANDOFF;

  const matches = (await catalog.aliases()).filter(({ alias }) =>
    (' ' + question.replace(/[^\p{L}\p{N}\s-]/gu, ' ') + ' ').includes(' ' + alias + ' '));
  const productIds = [...new Set(matches.map(({ productId }) => productId))];
  if (productIds.length !== 1) {
    return {
      text: 'Boleh sebutkan satu produk dan jumlahnya, Kak? Pilih Kaos 30s, Kaos 24s, atau Totebag Kanvas.',
      source: 'clarification',
    };
  }

  const quantities = [...question.matchAll(/(?<![\p{L}\p{N}.,+-])([1-9]\d{0,3})\s*(?=pcs\b|pc\b|buah\b|item\b|kaos\b|totebag\b)/gu)];
  if (quantities.length !== 1 || /\d\s*(?:-|–|—|sampai|hingga|atau)\s*\d/u.test(question)) {
    return { text: 'Berapa jumlah yang ingin dipesan, Kak? Contohnya 25 pcs.', source: 'clarification' };
  }

  const quantity = Number(quantities[0][1]);
  const product = await catalog.quote(productIds[0], quantity);
  if (!product) return HANDOFF;
  if (quantity < product.minOrder) {
    return {
      text: `Minimum pemesanan ${product.name} adalah ${product.minOrder} pcs, Kak.`,
      source: 'catalog', evidenceId: product.id,
    };
  }

  const unitPrice = product.tierPrice ?? product.basePrice;
  if (unitPrice === null || !Number.isSafeInteger(unitPrice * quantity)) return HANDOFF;
  return {
    text: `Untuk ${quantity} pcs ${product.name}, harganya ${rupiah(unitPrice)}/pcs. Totalnya ${rupiah(unitPrice * quantity)}, Kak.`,
    source: 'catalog', evidenceId: product.id,
  };
}

export function demoCatalog(db: D1Database): DemoCatalog {
  return {
    lookupFaq(id) {
      return db.prepare(`SELECT id, title, body FROM knowledge_items
        WHERE tenant_id = ? AND id = ? AND kind = 'faq' AND visibility = 'public' AND published = 1`)
        .bind(DEMO_TENANT, id).first<Faq>();
    },
    async aliases() {
      const { results } = await db.prepare(`SELECT a.product_id AS productId, a.alias_norm AS alias
        FROM product_aliases a
        JOIN products p ON p.tenant_id = a.tenant_id AND p.id = a.product_id
        WHERE a.tenant_id = ? AND p.active = 1 ORDER BY a.alias_norm LIMIT 50`)
        .bind(DEMO_TENANT).all<Alias>();
      return results;
    },
    quote(productId, quantity) {
      return db.prepare(`SELECT p.id, p.sku, p.name, p.variant,
        p.base_price_idr AS basePrice, p.min_order AS minOrder,
        (SELECT t.unit_price_idr FROM price_tiers t
          WHERE t.tenant_id = p.tenant_id AND t.product_id = p.id AND t.min_qty <= ?
          ORDER BY t.min_qty DESC LIMIT 1) AS tierPrice
        FROM products p WHERE p.tenant_id = ? AND p.id = ? AND p.active = 1`)
        .bind(quantity, DEMO_TENANT, productId).first<Product & { tierPrice: number | null }>();
    },
  };
}

export async function getDemoData(db: D1Database): Promise<DemoData | null> {
  const business = await db.prepare(`SELECT name, slug, timezone FROM tenants
    WHERE id = ? AND status = 'active'`).bind(DEMO_TENANT).first<DemoData['business']>();
  if (!business) return null;

  const [products, faqs] = await Promise.all([
    db.prepare(`SELECT id, sku, name, variant, base_price_idr AS basePrice, min_order AS minOrder
      FROM products WHERE tenant_id = ? AND active = 1 ORDER BY id LIMIT 30`)
      .bind(DEMO_TENANT).all<Product>(),
    db.prepare(`SELECT id, title, body FROM knowledge_items WHERE tenant_id = ?
      AND kind = 'faq' AND visibility = 'public' AND published = 1 ORDER BY id LIMIT 30`)
      .bind(DEMO_TENANT).all<Faq>(),
  ]);
  return { business, products: products.results, faqs: faqs.results };
}

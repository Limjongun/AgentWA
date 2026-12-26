import type { D1Database } from '@cloudflare/workers-types';
import { rupiah, type CatalogReply } from '../shared/catalog';

type Faq = { id: string; title: string; body: string };
type Product = { id: string; name: string; variant: string };
type Quote = { basePrice: number | null; tierPrice: number | null; minimum: number };
export type AnswerData = {
  faqs(question: string): Promise<Faq[]>;
  products(question: string): Promise<Product[]>;
  quote(productId: string, quantity: number): Promise<Quote | null>;
};

export const unavailable = { text: 'Informasi ini belum tersedia di katalog atau FAQ.' };

function normalize(question: string) {
  return question.toLowerCase().replace(/[^\p{L}\p{N}._\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
}

export async function answerFromCatalog(message: string, data: AnswerData): Promise<CatalogReply> {
  const question = message.toLowerCase().replace(/[.!?\s]+$/u, '').replace(/\s+/g, ' ').trim();
  const faqs = await data.faqs(question);
  if (faqs.length > 1) return { text: 'Ada lebih dari satu FAQ dengan pertanyaan ini. Periksa daftar FAQ.' };
  const faq = faqs[0];
  if (faq) return { text: faq.body, source: { type: 'faq', id: faq.id, name: faq.title } };

  if (!/\b(harga|berapa|biaya|total)\b/u.test(question) ||
    /\b(diskon|nego|komplain|refund|retur|stok|stock|ongkir|kirim|ready)\b/u.test(question)) return unavailable;

  const products = await data.products(normalize(question));
  if (products.length !== 1) return { text: 'Sebutkan satu nama atau SKU produk dan jumlah yang ingin dipesan.' };
  const product = products[0];
  const word = normalize(product.name).split(/[ ._-]+/u)[0];
  const units = ['pcs', 'pc', 'buah', 'unit', 'item', word].filter(Boolean).join('|');
  const quantities = [...question.matchAll(new RegExp(`(?<![\\p{L}\\p{N}.,+-])([1-9]\\d{0,6})\\s*(?=(?:${units})\\b)`, 'gu'))];
  if (quantities.length !== 1 || /\d\s*(?:-|–|—|sampai|hingga|atau)\s*\d/u.test(question)) {
    return { text: 'Berapa jumlah yang ingin dipesan? Tulis jumlah seperti “25 pcs”.' };
  }

  const quantity = Number(quantities[0][1]);
  if (quantity > 1_000_000) return { text: 'Untuk pesanan di atas 1.000.000 pcs, hubungi admin.' };
  return formatQuote(product, quantity, await data.quote(product.id, quantity));
}

export function formatQuote(product: Product, quantity: number, price: Quote | null): CatalogReply {
  if (!price) return unavailable;
  const name = product.variant ? `${product.name} (${product.variant})` : product.name;
  const source = { type: 'product' as const, id: product.id, name };
  if (quantity < price.minimum) {
    return { text: `Minimum pemesanan ${name} adalah ${price.minimum} pcs.`, source };
  }

  const unitPrice = price.tierPrice ?? price.basePrice;
  if (unitPrice === null || !Number.isSafeInteger(unitPrice * quantity)) return unavailable;
  return { text: `${quantity} pcs ${name} × ${rupiah(unitPrice)} = ${rupiah(unitPrice * quantity)}.`, source };
}

export function tenantAnswerData(db: D1Database, tenantId: string, includeDraftPrice = false): AnswerData {
  return {
    async faqs(question) {
      const { results } = await db.prepare(`SELECT id, title, body FROM knowledge_items
        WHERE tenant_id = ? AND kind = 'faq' AND visibility = 'public' AND published = 1
        AND LOWER(RTRIM(title, ' .?!')) = ? LIMIT 2`).bind(tenantId, question).all<Faq>();
      return results;
    },
    async products(question) {
      const { results } = await db.prepare(`SELECT p.id, p.name, p.variant FROM products p
        WHERE p.tenant_id = ?1 AND p.active = 1 AND p.deleted_at IS NULL
        AND (instr(?2, ' ' || LOWER(p.name) || ' ') > 0
          OR instr(?2, ' ' || LOWER(p.sku) || ' ') > 0
          OR EXISTS (SELECT 1 FROM product_aliases a WHERE a.tenant_id = p.tenant_id AND a.product_id = p.id
            AND instr(?2, ' ' || a.alias_norm || ' ') > 0))
        LIMIT 2`).bind(tenantId, ` ${question} `).all<Product>();
      return results;
    },
    quote(productId, quantity) {
      return db.prepare(`SELECT p.base_price_idr AS basePrice, p.min_order AS minimum,
        (SELECT t.unit_price_idr FROM price_tiers t WHERE t.tenant_id = p.tenant_id AND t.product_id = p.id AND t.min_qty <= ?
          ORDER BY t.min_qty DESC LIMIT 1) AS tierPrice
        FROM products p WHERE p.tenant_id = ? AND p.id = ? AND (p.active = 1 OR ? = 1) AND p.deleted_at IS NULL`)
        .bind(quantity, tenantId, productId, Number(includeDraftPrice)).first<Quote>();
    },
  };
}

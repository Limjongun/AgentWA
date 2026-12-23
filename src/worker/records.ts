import type { D1PreparedStatement } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { z } from 'zod';
import { ApiError, input, notFound, ownerOnly, type ApiContext, type ApiEnv } from './api';

const faq = z.strictObject({
  title: z.string().trim().min(1).max(180), body: z.string().trim().min(1).max(4000),
  visibility: z.enum(['internal', 'public', 'secret']).optional(), published: z.boolean().optional(),
});
const money = z.number().int().min(0).max(1_000_000_000_000);
const quantity = z.number().int().min(1).max(1_000_000);
const aliases = z.array(z.string().trim().min(1).max(60).transform((value) => value.toLowerCase().replace(/\s+/g, ' ')))
  .max(20).transform((values) => [...new Set(values)]);
const tiers = z.array(z.strictObject({ minQty: quantity, unitPrice: money })).max(20)
  .refine((values) => new Set(values.map((tier) => tier.minQty)).size === values.length, 'Minimum jumlah per tier harus unik.');
const product = z.strictObject({
  sku: z.string().trim().min(1).max(60).regex(/^[A-Za-z0-9._-]+$/).transform((value) => value.toUpperCase()),
  name: z.string().trim().min(1).max(150),
  variant: z.string().trim().max(100).optional(), description: z.string().trim().max(2000).optional(),
  basePrice: money.nullable().optional(), stockQty: z.number().int().min(0).max(1_000_000).nullable().optional(),
  minOrder: quantity.optional(), active: z.boolean().optional(), aliases: aliases.optional(), priceTiers: tiers.optional(),
});

const faqSelect = 'id, title, body, visibility, published, updated_at AS updatedAt';
const productSelect = `id, sku, name, variant, description, base_price_idr AS basePrice, stock_qty AS stockQty,
  min_order AS minOrder, active, updated_at AS updatedAt`;
type FaqRow = { id: string; published: number };
type ProductRow = { id: string; active: number; sku: string };
type ProductCollections = Pick<z.infer<typeof product>, 'aliases' | 'priceTiers'>;
const records = new Hono<ApiEnv>();

function page<T extends { id: string }>(results: T[]) {
  const items = results.slice(0, 50);
  return { items, nextCursor: results.length > 50 ? items[items.length - 1].id : null };
}
function cursor(c: ApiContext) {
  const after = c.req.query('cursor') ?? '';
  if (!/^[\w-]{0,64}$/.test(after)) throw new ApiError(400, 'invalid_cursor', 'Cursor tidak valid.');
  return after;
}

records.get('/knowledge', async (c) => {
  ownerOnly(c);
  const { results } = await c.env.DB.prepare(`SELECT ${faqSelect} FROM knowledge_items
    WHERE tenant_id = ? AND kind = 'faq' AND id > ? ORDER BY id LIMIT 51`)
    .bind(c.get('workspace').id, cursor(c)).all<FaqRow>();
  return c.json(page(results.map((item) => ({ ...item, published: Boolean(item.published) }))));
});

records.get('/knowledge/:itemId', async (c) => {
  ownerOnly(c);
  const item = await c.env.DB.prepare(`SELECT ${faqSelect} FROM knowledge_items
    WHERE tenant_id = ? AND kind = 'faq' AND id = ?`)
    .bind(c.get('workspace').id, c.req.param('itemId')).first<FaqRow>();
  if (!item) notFound();
  return c.json({ ...item, published: Boolean(item.published) });
});

records.post('/knowledge', async (c) => {
  ownerOnly(c);
  const data = await input(c, faq);
  const id = crypto.randomUUID();
  const item = await c.env.DB.prepare(`INSERT INTO knowledge_items(tenant_id,id,kind,title,body,visibility,published)
    VALUES (?, ?, 'faq', ?, ?, ?, ?) RETURNING ${faqSelect}`)
    .bind(c.get('workspace').id, id, data.title, data.body, data.visibility ?? 'internal', Number(data.published ?? false)).first<FaqRow>();
  if (!item) throw new Error('FAQ insert did not return a row.');
  return c.json({ ...item, published: Boolean(item.published) }, 201);
});

records.patch('/knowledge/:itemId', async (c) => {
  ownerOnly(c);
  const data = await input(c, faq.partial().refine((value) => Object.keys(value).length > 0, 'Isi perubahan FAQ.'));
  const item = await c.env.DB.prepare(`UPDATE knowledge_items SET title = COALESCE(?, title), body = COALESCE(?, body),
    visibility = COALESCE(?, visibility), published = COALESCE(?, published), updated_at = ?
    WHERE tenant_id = ? AND kind = 'faq' AND id = ? RETURNING ${faqSelect}`)
    .bind(data.title ?? null, data.body ?? null, data.visibility ?? null, data.published === undefined ? null : Number(data.published),
      new Date().toISOString(), c.get('workspace').id, c.req.param('itemId')).first<FaqRow>();
  if (!item) notFound();
  return c.json({ ...item, published: Boolean(item.published) });
});

records.delete('/knowledge/:itemId', async (c) => {
  ownerOnly(c);
  const result = await c.env.DB.prepare("DELETE FROM knowledge_items WHERE tenant_id = ? AND kind = 'faq' AND id = ?")
    .bind(c.get('workspace').id, c.req.param('itemId')).run();
  if (!result.meta.changes) notFound();
  return c.body(null, 204);
});

function productCollections(c: ApiContext, productId: string, data: ProductCollections): D1PreparedStatement[] {
  const tenantId = c.get('workspace').id;
  const db = c.env.DB;
  const activeRow = 'EXISTS (SELECT 1 FROM products WHERE tenant_id = ? AND id = ? AND deleted_at IS NULL)';
  const writes = [];
  if (data.aliases) {
    writes.push(db.prepare(`DELETE FROM product_aliases WHERE tenant_id = ? AND product_id = ? AND ${activeRow}`)
      .bind(tenantId, productId, tenantId, productId));
    for (const alias of data.aliases) {
      writes.push(db.prepare(`INSERT INTO product_aliases(tenant_id,product_id,alias_norm)
        SELECT ?, ?, ? WHERE ${activeRow}`).bind(tenantId, productId, alias, tenantId, productId));
    }
  }
  if (data.priceTiers) {
    writes.push(db.prepare(`DELETE FROM price_tiers WHERE tenant_id = ? AND product_id = ? AND ${activeRow}`)
      .bind(tenantId, productId, tenantId, productId));
    for (const tier of data.priceTiers) {
      writes.push(db.prepare(`INSERT INTO price_tiers(tenant_id,product_id,min_qty,unit_price_idr)
        SELECT ?, ?, ?, ? WHERE ${activeRow}`).bind(tenantId, productId, tier.minQty, tier.unitPrice, tenantId, productId));
    }
  }
  return writes;
}

async function productDetails(c: ApiContext, id: string) {
  const tenant = c.get('workspace').id;
  const db = c.env.DB;
  const [productResult, aliasResult, tierResult] = await db.batch<Record<string, unknown>>([
    db.prepare(`SELECT ${productSelect} FROM products WHERE tenant_id = ? AND id = ? AND deleted_at IS NULL`).bind(tenant, id),
    db.prepare('SELECT alias_norm AS alias FROM product_aliases WHERE tenant_id = ? AND product_id = ? ORDER BY alias_norm').bind(tenant, id),
    db.prepare('SELECT min_qty AS minQty, unit_price_idr AS unitPrice FROM price_tiers WHERE tenant_id = ? AND product_id = ? ORDER BY min_qty')
      .bind(tenant, id),
  ]);
  const row = productResult.results[0] as (ProductRow & Record<string, unknown>) | undefined;
  if (!row) notFound();
  return { ...row, active: Boolean(row.active), aliases: aliasResult.results.map((value) => value.alias), priceTiers: tierResult.results };
}

records.get('/products', async (c) => {
  ownerOnly(c);
  const { results } = await c.env.DB.prepare(`SELECT ${productSelect} FROM products
    WHERE tenant_id = ? AND deleted_at IS NULL AND id > ? ORDER BY id LIMIT 51`)
    .bind(c.get('workspace').id, cursor(c)).all<ProductRow>();
  return c.json(page(results.map((item) => ({ ...item, active: Boolean(item.active) }))));
});

records.get('/products/:productId', async (c) => {
  ownerOnly(c);
  return c.json(await productDetails(c, c.req.param('productId')));
});

function productWriteError(error: unknown): never {
  if (error instanceof Error && error.message.includes('UNIQUE constraint failed: products.tenant_id, products.sku')) {
    throw new ApiError(409, 'sku_unavailable', 'SKU sudah digunakan di workspace ini.');
  }
  throw error;
}

records.post('/products', async (c) => {
  ownerOnly(c);
  const data = await input(c, product);
  const id = crypto.randomUUID();
  const db = c.env.DB;
  try {
    await db.batch([
      db.prepare(`INSERT INTO products(tenant_id,id,sku,name,variant,description,base_price_idr,stock_qty,min_order,active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(c.get('workspace').id, id, data.sku, data.name, data.variant ?? '', data.description ?? '',
          data.basePrice ?? null, data.stockQty ?? null, data.minOrder ?? 1, Number(data.active ?? false)),
      ...productCollections(c, id, data),
    ]);
  } catch (error) {
    productWriteError(error);
  }
  return c.json(await productDetails(c, id), 201);
});

records.patch('/products/:productId', async (c) => {
  ownerOnly(c);
  const data = await input(c, product.partial().refine((value) => Object.keys(value).length > 0, 'Isi perubahan produk.'));
  const id = c.req.param('productId');
  const db = c.env.DB;
  try {
    const [result] = await db.batch([
      db.prepare(`UPDATE products SET sku = COALESCE(?, sku), name = COALESCE(?, name), variant = COALESCE(?, variant),
        description = COALESCE(?, description), base_price_idr = CASE WHEN ? THEN ? ELSE base_price_idr END,
        stock_qty = CASE WHEN ? THEN ? ELSE stock_qty END, min_order = COALESCE(?, min_order),
        active = COALESCE(?, active), updated_at = ?
        WHERE tenant_id = ? AND id = ? AND deleted_at IS NULL`)
        .bind(data.sku ?? null, data.name ?? null, data.variant ?? null, data.description ?? null,
          Number(data.basePrice !== undefined), data.basePrice ?? null, Number(data.stockQty !== undefined), data.stockQty ?? null,
          data.minOrder ?? null, data.active === undefined ? null : Number(data.active),
          new Date().toISOString(), c.get('workspace').id, id),
      ...productCollections(c, id, data),
    ]);
    if (!result.meta.changes) notFound();
  } catch (error) {
    productWriteError(error);
  }
  return c.json(await productDetails(c, id));
});

records.delete('/products/:productId', async (c) => {
  ownerOnly(c);
  const now = new Date().toISOString();
  const result = await c.env.DB.prepare(`UPDATE products SET deleted_at = ?, updated_at = ?, active = 0
    WHERE tenant_id = ? AND id = ? AND deleted_at IS NULL`)
    .bind(now, now, c.get('workspace').id, c.req.param('productId')).run();
  if (!result.meta.changes) notFound();
  return c.body(null, 204);
});

export { records };

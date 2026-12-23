INSERT INTO tenants (id, slug, name, status, knowledge_version)
VALUES ('demo-sablon', 'sablon-jaya', 'Sablon Jaya', 'active', 1);

INSERT INTO products (tenant_id, id, sku, name, variant, base_price_idr, min_order, active)
VALUES
  ('demo-sablon', 'ts30', 'TS-30S', 'Kaos Cotton Combed 30s', 'Cotton Combed 30s', 65000, 12, 1),
  ('demo-sablon', 'ts24', 'TS-24S', 'Kaos Cotton Combed 24s', 'Cotton Combed 24s', 72000, 12, 1),
  ('demo-sablon', 'tote', 'TB-CANVAS', 'Totebag Kanvas', 'Kanvas natural', 38000, 20, 1);

INSERT INTO product_aliases (tenant_id, product_id, alias_norm)
VALUES
  ('demo-sablon', 'ts30', 'kaos 30s'),
  ('demo-sablon', 'ts30', '30s'),
  ('demo-sablon', 'ts24', 'kaos 24s'),
  ('demo-sablon', 'ts24', '24s'),
  ('demo-sablon', 'tote', 'totebag');

INSERT INTO price_tiers (tenant_id, product_id, min_qty, unit_price_idr)
VALUES ('demo-sablon', 'ts30', 100, 59000);

INSERT INTO knowledge_items (tenant_id, id, kind, title, body, visibility, published)
VALUES
  ('demo-sablon', 'timeline', 'faq', 'Berapa lama pengerjaannya?', 'Estimasi pengerjaan 5–7 hari kerja setelah desain disetujui, Kak.', 'public', 1),
  ('demo-sablon', 'hours', 'faq', 'Kapan jam operasionalnya?', 'Kami buka Senin–Sabtu, pukul 09.00–17.00 WIB, Kak.', 'public', 1),
  ('demo-sablon', 'payment', 'faq', 'Bagaimana cara memesan?', 'Sampaikan bahan, jumlah dan desain yang diinginkan, Kak. Admin akan mengonfirmasi detail pesanan.', 'public', 1);

INSERT INTO channel_connections (tenant_id, id, channel, state)
VALUES ('demo-sablon', 'demo-web', 'web', 'connected'),
       ('demo-sablon', 'demo-wa', 'whatsapp', 'not_connected');

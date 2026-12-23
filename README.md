# AgentWA

Fondasi web SaaS layanan pelanggan UMKM dari blueprint CSai. React, Vite, TypeScript, Hono, Cloudflare Workers Static Assets dan D1.

## Jalankan lokal

Butuh Node.js 22.12+ dan npm.

```sh
npm ci
npm run db:migrate:local
npm run dev
```

- `/` membuka landing page.
- `/app/sablon-jaya` membuka workspace demo dengan contoh Inbox, Pengetahuan, Katalog, Playground, Kanal, dan Pengaturan AI.
- `/c/sablon-jaya` membuka Web Chat demo.
- `/healthz` memeriksa Worker dan keberadaan seed D1.

Coba **Berapa harga 25 kaos 30s?** di Playground atau Web Chat. Worker membaca katalog demo di D1 dan menghitung total Rp1.625.000. Untuk 100 pcs, harga tier Rp59.000/pcs digunakan. Pertanyaan yang kekurangan data mendapat klarifikasi atau penanda perlu admin. Percakapan demo hanya disimpan di memori halaman. Jangan masukkan data pribadi.

## Verifikasi

```sh
npm run typecheck
npm run lint
npm test
npm run deploy:check
npm run test:integration
```

Jalankan perintah integrasi saat Worker lokal sudah aktif. Gunakan `AGENTWA_TEST_URL` untuk menguji deployment demo lain. CI menjalankan pengecekan ini bersama migrasi lokal pada push dan pull request.

## Deploy ke Cloudflare Workers

Gunakan akun Cloudflare yang dipilih untuk AgentWA. Jalankan login Wrangler atau gunakan variabel standar `CLOUDFLARE_ACCOUNT_ID` dan `CLOUDFLARE_API_TOKEN` dari penyimpanan kredensial. Dibutuhkan akses Workers dan D1 untuk deployment.

```sh
npx wrangler login
npm run deploy
```

Deploy membangun aset, mencari atau membuat D1 bernama `agentwa-db`, menerapkan migration, dan mengunggah Worker `agentwa`. Perintah dapat diulang untuk database yang sama. ID D1 ditentukan saat deploy, sehingga file konfigurasi versi Git bisa digunakan untuk lingkungan lokal dengan binding yang sama. Untuk akun preview sementara yang bisa diklaim, jalankan `npm run deploy -- --temporary`. Cloudflare memberikan URL claim melalui Wrangler.

Mode fondasi hanya menggunakan fixture sintetis. Auth, workspace pelanggan aktif, editor dan penerbitan konfigurasi, inbox persisten, penyerahan ke admin sungguhan, WhatsApp Cloud API, dan inference eksternal berada di fase berikutnya. D1 sudah berisi skema inti tenant, peran, knowledge, katalog, percakapan, dan pekerjaan kanal. Tidak ada token Meta, DeepSeek atau OpenCode yang dibutuhkan dalam fase ini.

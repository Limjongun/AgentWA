# AgentWA

Web SaaS layanan pelanggan UMKM dari blueprint CSai. React, Vite, TypeScript, Hono, Cloudflare Workers Static Assets dan D1.

## Workspace dan hak akses

- `/login` membuka login Google dan `/workspaces` menampilkan workspace milik akun yang sedang masuk.
- Owner membuat workspace, menyunting profil, mengelola FAQ dan katalog, serta membagikan undangan agent. Undangan ditujukan ke email akun Google tertentu, berlaku 24 jam, dan hanya bisa digunakan sekali.
- Agent dapat membuka workspace yang mengundangnya. FAQ, katalog, profil bisnis, dan tim hanya bisa diakses owner. Satu akun dapat memegang peran berbeda di beberapa workspace.
- FAQ baru berstatus draf dan memiliki pengaturan visibilitas. Katalog mendukung harga, stok, minimum pesanan, alias, dan harga bertingkat. Hapus produk mengarsipkan produk dan mempertahankan SKU untuk riwayat katalog.
- API workspace berada di `/api/v1`. Sesi disimpan di D1 dan hak akses diperiksa pada setiap permintaan.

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
npm run test:isolation
npm run test:integration
```

`test:isolation` membuat database lokal sementara, menyiapkan sesi sintetis, lalu menguji API Worker. Jalankan `test:integration` saat Worker lokal sudah aktif. Gunakan `AGENTWA_TEST_URL` untuk menguji deployment demo lain. CI menjalankan pengecekan ini bersama migrasi lokal pada push dan pull request.

## Deploy ke Cloudflare Workers

Gunakan akun Cloudflare yang dipilih untuk AgentWA. Jalankan login Wrangler atau gunakan variabel standar `CLOUDFLARE_ACCOUNT_ID` dan `CLOUDFLARE_API_TOKEN` dari penyimpanan kredensial. Dibutuhkan akses Workers dan D1 untuk deployment.

```sh
npx wrangler login
npm run deploy
```

Deploy membangun aset, mencari atau membuat D1 bernama `agentwa-db`, menerapkan migration, dan mengunggah Worker `agentwa`. Perintah dapat diulang untuk database yang sama. ID D1 ditentukan saat deploy, sehingga file konfigurasi versi Git bisa digunakan untuk lingkungan lokal dengan binding yang sama. Untuk akun preview sementara yang bisa diklaim, jalankan `npm run deploy -- --temporary`. Cloudflare memberikan URL claim melalui Wrangler.

## Aktifkan login Google

Buat OAuth Client bertipe **Web application** di Google Cloud. Tambahkan URL berikut pada **Authorized redirect URIs**, dengan origin yang benar untuk deployment AgentWA:

```text
https://<host-agentwa>/api/v1/auth/google/callback
```

Untuk pengembangan, daftarkan juga `http://localhost:8787/api/v1/auth/google/callback` dan buka aplikasi lewat `localhost:8787`. Isi `OIDC_CLIENT_ID` dan `OIDC_CLIENT_SECRET` di `.dev.vars` lokal.

Untuk Worker yang dimiliki akun Cloudflare Anda, masukkan kedua nilai melalui **Settings → Variables and Secrets** atau jalankan perintah ini setelah deployment dan login ke akun Cloudflare yang benar:

```sh
npx wrangler secret put OIDC_CLIENT_ID
npx wrangler secret put OIDC_CLIENT_SECRET
```

Jika OAuth app Google masih dalam mode pengujian, tambahkan akun yang akan mencoba AgentWA ke daftar pengguna uji di Google Cloud. Periksa `GET /api/v1/auth/status` untuk memastikan kedua pengaturan terdeteksi. Uji satu login dan logout melalui browser setelah pengaturan tersedia.

Web Chat Sablon Jaya tetap memakai fixture sintetis. Alur Web Chat bisnis aktif, impor CSV katalog, editor persona AI, inbox operasional, WhatsApp Cloud API, dan inference eksternal dikerjakan di luar perubahan ini.

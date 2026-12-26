# AgentWA

Web SaaS layanan pelanggan UMKM dari blueprint CSai. React, Vite, TypeScript, Hono, Cloudflare Workers Static Assets dan D1.

## Workspace dan hak akses

- `/login` dan `/register` memakai akun Google yang sama. Login pertama membuat akun AgentWA, lalu `/workspaces` menampilkan workspace akun tersebut.
- Owner membuat workspace, menyunting profil, mengelola FAQ dan katalog, serta membagikan undangan agent. Undangan ditujukan ke email akun Google tertentu, berlaku 24 jam, dan hanya bisa digunakan sekali.
- Agent dapat membuka workspace yang mengundangnya. FAQ, katalog, profil bisnis, dan tim hanya bisa diakses owner. Satu akun dapat memegang peran berbeda di beberapa workspace.
- FAQ baru berstatus draf dan memiliki pengaturan visibilitas. Katalog mendukung harga, stok, minimum pesanan, alias, dan harga bertingkat. Hapus produk mengarsipkan produk dan mempertahankan SKU untuk riwayat katalog.
- API workspace berada di `/api/v1`. Sesi disimpan di D1 dan hak akses diperiksa pada setiap permintaan.
- Ringkasan membaca status profil, produk aktif, dan FAQ publik dari workspace. Tab Uji jawaban memakai katalog dan FAQ publik yang diterbitkan oleh owner.

## Jalankan lokal

Butuh Node.js 22.12+ dan npm.

```sh
npm ci
npm run db:migrate:local
npm run dev
```

- `/` membuka landing page.
- `/workspaces` membuka daftar workspace setelah login.
- `/app/:id/preview` memungkinkan owner menguji jawaban dari katalog dan FAQ publik workspace.
- `/healthz` memeriksa Worker dan skema D1.

Untuk menguji harga, aktifkan sebuah produk dengan harga dasar dan coba pertanyaan yang memuat nama atau SKU serta jumlah seperti `25 pcs`. Untuk menguji FAQ, terbitkan pertanyaan dengan visibilitas Publik dan masukkan judulnya. Balasan uji hanya tampil di workspace.

## Verifikasi

```sh
npm run typecheck
npm run lint
npm test
npm run deploy:check
npm run test:isolation
npm run test:integration
```

`test:isolation` membuat database lokal sementara, menyiapkan sesi sintetis, lalu menguji API Worker. Jalankan `test:integration` saat Worker lokal sudah aktif. Gunakan `AGENTWA_TEST_URL` untuk menguji deployment yang sudah aktif. CI menjalankan pengecekan ini bersama migrasi lokal pada push dan pull request.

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

## Uji model di workspace draf

Untuk memakai Workers AI, atur `WORKERS_AI_PREVIEW_WORKSPACE_ID` ke ID workspace draf. Menu **Uji jawaban** untuk pemilik workspace tersebut memakai Gemma 4 26B (`@cf/google/gemma-4-26b-a4b-it`) lewat binding `AI` dan memilihnya bila kedua penyedia aktif. Deployment akun Cloudflare lewat `npm run deploy` memasang binding tersebut. Untuk inferensi dari Wrangler lokal, pakai konfigurasi uji dengan `ai: { binding: 'AI', remote: true }`.

Untuk menyalakan uji DeepSeek, simpan API key OpenCode sebagai secret `OPENCODE_API_KEY` dan atur `OPENCODE_PREVIEW_WORKSPACE_ID` ke ID workspace draf yang dipilih. Menu **Uji jawaban** untuk pemilik workspace tersebut memakai DeepSeek V4.1 Flash (`deepseek-v4.1-flash`) melalui OpenCode API. Pertanyaan, judul, dan kata pencarian dikirim untuk memilih sumber. Isi FAQ dan perhitungan harga tetap berasal dari D1. Endpoint OpenCode API memakai saldo Console.

Alur pengujian ini terpisah dari Web Chat publik, inbox operasional, dan WhatsApp Cloud API.

## Uji koneksi WhatsApp Business

Gunakan nomor uji WhatsApp Cloud API yang disediakan Meta di menu **API Setup**. Salin **Phone number ID** dan **WhatsApp Business Account ID** dari nomor uji tersebut.

Tambahkan pengaturan di **Cloudflare Workers → AgentWA → Settings → Variables and Secrets**.

| Binding | Nilai |
| --- | --- |
| `META_WHATSAPP_TEST_WORKSPACE_ID` | ID workspace yang akan menjalankan uji satu nomor |
| `META_WHATSAPP_PHONE_NUMBER_ID` | Phone number ID dari Meta |
| `META_WHATSAPP_BUSINESS_ACCOUNT_ID` | WhatsApp Business Account ID dari Meta |
| `META_WHATSAPP_VERIFY_TOKEN` | Secret acak yang dibuat sendiri. Masukkan nilai yang sama di Meta dan Cloudflare |
| `META_WHATSAPP_APP_SECRET` | App Secret dari **App settings → Basic** di Meta, simpan sebagai secret |

1. Buka **WhatsApp** di workspace untuk mengambil Callback URL `https://<host-agentwa>/api/webhooks/whatsapp`.
2. Masuk ke **WhatsApp → Configuration** di Meta, masukkan Callback URL dan Verify Token, lalu simpan. Langgani field `messages` dan pastikan aplikasi berlangganan ke WhatsApp Business Account yang sesuai.
3. Tambahkan nomor penerima uji di **API Setup**. Dari nomor penerima yang terverifikasi, kirim `Hai` ke nomor uji Meta, lalu klik **Periksa koneksi** di AgentWA.

AgentWA memeriksa tanda tangan payload serta pasangan ID akun dan nomor, lalu menyimpan waktu penerimaan pesan pertama. Uji ini hanya memeriksa penerimaan webhook. Isi chat dan nomor pelanggan tidak disimpan, dan pengiriman balasan WhatsApp belum aktif pada alur ini. Alur ini tidak memerlukan Access Token WhatsApp untuk menerima webhook.

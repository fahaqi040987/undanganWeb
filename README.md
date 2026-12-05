# 💌 HapWed — Undangan Online Multi-Tema dengan Sewa Langganan

**HapWed** adalah aplikasi undangan pernikahan online: **penyewa** memilih tema, mengisi konten undangan, lalu menyewa dalam hitungan bulan. **Super admin** mengatur katalog tema, paket, dan harga, serta memverifikasi pembayaran.

Dibangun di atas template undangan [dewanakl/undangan](https://github.com/dewanakl/undangan) dengan tambahan backend Express + SQLite.

---

## ✨ Fitur

| Peran | Kemampuan |
|---|---|
| **Super admin** (`console.html`) | Statistik platform · verifikasi pembayaran · CRUD tema · CRUD paket & harga · CRUD akun pembayaran · kelola penyewa |
| **Penyewa** (`dashboard.html`) | Daftar & verifikasi email · isi konten undangan · pilih tema · pesan paket · unggah bukti transfer · perpanjang langganan · moderasi ucapan |
| **Tamu** (`/u/:slug`) | Undangan per tema · countdown · ucapan & doa · RSVP · like (tap-tap) · simpan ke Google Calendar · Love Gift |

- **6 tema siap pakai**: Elegant Rose, Rustic Sage, Midnight Noir, Javanese Batik, Minimal Mono, Floral Pastel.
- **Sewa bulanan** dengan harga yang diatur admin (default 1 / 3 / 12 bulan).
- **Pembayaran manual**: transfer bank atau QRIS, diverifikasi admin.
- **Perpanjangan aditif**: masa aktif baru dihitung dari tanggal berakhir sebelumnya, bukan dari hari ini.

---

## 🧱 Tech Stack

- **Backend**: Node.js 22, Express 5, SQLite (`better-sqlite3`), Drizzle ORM, zod, JWT, bcrypt, multer, nodemailer
- **Frontend**: HTML + CSS + Vanilla JS (ESM), Bootstrap 5.3, Font Awesome 7, AOS, canvas-confetti
- **Build**: esbuild (`js/*.js` → `dist/`)

---

## 📂 Struktur

```text
├── index.html                 # template undangan (demo di "/", data-driven di "/u/:slug")
├── dashboard.html             # dashboard penyewa
├── console.html               # panel super admin
├── css/
│   ├── common.css
│   ├── animation.css
│   ├── guest.css
│   ├── admin.css
│   ├── theme.css              # pemetaan token tema → Bootstrap
│   └── themes/                # 1 berkas per tema (css variable skin)
├── js/                        # entry: guest.js, admin.js, console.js
│   ├── app/guest/             # render.js, theme-skin.js, audio/image/video
│   ├── app/admin/             # auth, invitation-form, theme-picker, billing
│   ├── app/console/           # orders, themes, plans, accounts, tenants
│   ├── common/                # util, session, storage, theme, offline
│   └── connection/            # request, cache, dto
├── server/
│   ├── index.js               # bootstrap Express + route halaman
│   ├── config.js              # env tervalidasi
│   ├── db/                    # client, schema (12 tabel), seed
│   ├── lib/                   # error, jwt, password, slug, mail, deep-merge
│   ├── middleware/            # auth, guest, validate, upload, ratelimit, error
│   ├── services/              # auth, invitation, theme, plan, order, subscription, comment, admin
│   ├── routes/                # auth, user, invitation, theme, catalog, public, order, guest, admin
│   └── jobs/                  # expire-subscriptions
├── data/app.db                # SQLite (dibuat otomatis, tidak di-commit)
└── uploads/proof/             # bukti transfer (tidak disajikan publik)
```

---

## 🚀 Instalasi

**Prasyarat:** Node.js **22+** (lihat `.nvmrc`).

```bash
nvm use 22

npm install
cp .env.example .env      # sesuaikan bila perlu
npm run db:push           # buat 12 tabel
npm run db:seed           # 6 tema, 3 paket, 2 akun pembayaran, super admin, tenant demo
npm run dev               # API + esbuild watch
```

Buka `http://localhost:8080`.

### Akun hasil seed

| Peran | Email | Password |
|---|---|---|
| Super admin | `admin@hapwed.test` | `Admin#12345` |
| Penyewa demo | `demo@hapwed.test` | `Demo#12345` |

> **Penting sebelum produksi:**
> ```bash
> openssl rand -hex 32          # → salin ke JWT_SECRET
> ```
> Server **menolak berjalan** saat `NODE_ENV=production` bila `JWT_SECRET` masih placeholder
> atau kurang dari 32 karakter. Ganti juga `SUPER_ADMIN_PASSWORD`.

### Scripts

| Perintah | Fungsi |
|---|---|
| `npm run dev` | API (`node --watch`) + bundler esbuild |
| `npm start` | Jalankan server saja |
| `npm run build` | Bundle `js/*.js` → `dist/` |
| `npm run db:push` / `db:generate` / `db:migrate` / `db:studio` | Drizzle |
| `npm run db:seed` | Isi data awal (idempoten) |
| `npm run lint:js` / `lint:css` / `lint:html` | Lint |

---

## 📤 Unggah Media Undangan

Penyewa mengunggah foto mempelai, gambar QRIS, musik, video, dan galeri langsung
dari dashboard — tidak ada lagi pengisian URL manual.

| Jenis | Format | Batas |
|---|---|---|
| Foto mempelai & QRIS | JPG / PNG / WEBP | 5 MB |
| Galeri | JPG / PNG / WEBP | 5 MB/foto, maks 30 foto |
| Musik | MP3 / M4A | 15 MB |
| Video | MP4 | 50 MB |

- Metadata disimpan di tabel `invitation_media`; berkas fisik di `uploads/media/`.
- Berkas disajikan lewat `GET /media/:id` dengan nama acak (tidak dapat ditebak).
- **Galeri hanya dapat diunggah selama langganan aktif** (foto, QRIS, musik, dan video tidak dibatasi).
- Batas dapat diubah lewat `.env`: `MAX_IMAGE_MB`, `MAX_AUDIO_MB`, `MAX_VIDEO_MB`, `MAX_GALLERY_ITEMS`.

### Normalisasi otomatis (sharp)

Setiap gambar yang diunggah dinormalkan sebelum disimpan:

| Jenis | Hasil |
|---|---|
| Galeri | 4:5 potret (maks 1080×1350), WebP q82 |
| Foto utama / mempelai | 1:1 (maks 1080×1080 / 900×900), WebP q82 |
| QRIS | **tanpa crop**, lossless PNG, maks 1200 px |

- Orientasi EXIF diterapkan (foto HP tidak miring), metadata dibuang.
- `withoutEnlargement` — foto kecil tidak dipaksa membesar.
- Berkas yang bukan gambar valid ditolak `400` (MIME dari klien tidak dipercaya).

Normalkan ulang foto lama:

```bash
npm run media:normalize -- --dry-run   # lihat rencana
npm run media:normalize                # terapkan
```

Skrip ini idempoten: gambar yang sudah sesuai target dilewati sehingga tidak
mengalami kompresi lossy berulang.

> `uploads/` wajib berada di volume persisten saat produksi dan ikut di-backup.

## 🛠️ Verifikasi Manual oleh Admin

Untuk kendala di sisi penyewa (bukti transfer gagal diunggah, tautan verifikasi
email tidak sampai, order tidak pernah dibuat), super admin dapat bertindak
langsung dari `console.html` → **Penyewa**:

| Tombol | Fungsi |
|---|---|
**Aktifkan / Perpanjangan** | Memberi atau menambah masa aktif tanpa order. Pilih paket **atau** isi durasi manual (1–3650 hari), lengkap dengan pratinjau tanggal berakhir |
**Verifikasi Email** | Menandai email penyewa terverifikasi (muncul hanya jika belum verifikasi) |

- Perpanjangan selalu **aditif** — `ends_at = max(sekarang, ends_at lama) + durasi`.
- Undangan berstatus `suspended` **tidak** dibuka otomatis oleh aktivasi.
- Setiap aksi tercatat di `audit_logs` (`subscription.grant`, `user.verify_email`)
  beserta aktor, durasi, alasan, dan IP.

Di tab **Pesanan**, order berstatus *Menunggu bayar* juga bisa diselesaikan bila
pembayaran sudah dipastikan manual: gunakan **Verifikasi** atau tombol
**Tandai Lunas** (tercatat sebagai diverifikasi manual tanpa bukti).

## 🔁 Alur Bisnis

```text
1. Admin  → console.html → Paket & Harga → atur harga + durasi
2. Penyewa → daftar → verifikasi email → isi konten → pilih tema
3. Penyewa → Langganan → pilih paket → Buat Pesanan (nominal dihitung server)
4. Penyewa → transfer/QRIS → unggah bukti  (status: awaiting_verification)
5. Admin  → Pesanan → Verifikasi → Setujui
6. Sistem → buat/perpanjang langganan, undangan terbit di /u/{slug}
```

Perpanjangan: `ends_at baru = max(sekarang, ends_at lama) + durasi paket`.

---

## 🎨 Menambah Tema Baru

1. Buat `css/themes/<slug>.css`:

```css
:root[data-theme="tema-baru"] {
    --theme-primary: #b76e79;
    --theme-primary-rgb: 183, 110, 121;
    --theme-accent: #f4e4e1;
    --theme-accent-rgb: 244, 228, 225;
    --theme-bg-light: #fffaf9;
    --theme-bg-dark: #1b1113;
    --theme-surface-light: #fdf2f0;
    --theme-surface-dark: #2a1a1d;
    --theme-card-light: #ffffff;
    --theme-card-dark: #23151a;
    --theme-text-light: #3d2b2f;
    --theme-text-dark: #f7ecea;
    --theme-font-heading: 'Sacramento', cursive;
    --theme-font-body: 'Josefin Sans', sans-serif;
    --theme-radius: 1.5rem;
    --theme-ornament: none;
}
```

2. Daftarkan temanya di `console.html` → **Tema** → **Baru** (atau `npm run db:seed` bila menambah ke `server/db/seed-data.js`).

---

## 🔌 Ringkasan API

**Publik**
`GET /api/themes` · `GET /api/plans` · `GET /api/payment-accounts` · `GET /api/catalog` · `GET /api/public/invitation/:slug` · `GET /media/:id` · `GET /api/health`

**Auth**
`POST /api/auth/register` · `GET /api/auth/verify` · `POST /api/auth/login` · `POST /api/session` · `POST /api/auth/forgot` · `POST /api/auth/reset` · `GET /api/auth/me`

**Penyewa** (Bearer JWT)
`GET|PATCH /api/user` · `PUT /api/key` · `GET|PUT /api/invitation` · `PUT /api/invitation/slug` · `POST /api/media/:kind` · `DELETE /api/media/:id` · `PUT /api/media/order` · `POST|GET /api/orders` · `POST /api/orders/:id/proof` · `GET /api/subscription` · `GET /api/stats` · `GET /api/download`

**Tamu** (header `x-access-key`)
`GET /api/v2/config` · `GET /api/v2/comment` · `POST /api/comment` · `PUT|DELETE /api/comment/:own` · `POST|PATCH /api/comment/:id` (like)

**Super admin** (Bearer JWT role `super_admin`)
`GET /api/admin/stats` · `GET /api/admin/orders` · `POST /api/admin/orders/:id/verify` · `GET|POST|PATCH|DELETE /api/admin/themes|plans|accounts` · `GET /api/admin/tenants` · `POST /api/admin/tenants/:id/toggle`

> Respons error selalu berbentuk `{ "error": ["pesan"] }` (untuk 5xx ditambah `id`).

---

## 🔐 Keamanan

- Root repo **tidak** di-serve; hanya `/assets`, `/css`, `/js`, `/dist` (allowlist). `data/app.db`, `.env`, `server/` tidak dapat diakses.
- Nominal order **selalu** dihitung server-side dari tabel `plans` / `theme_plans`.
- Bukti transfer tidak publik — diakses lewat route terautentikasi (pemilik atau super admin).
- Upload dibatasi MIME (JPG/PNG/WEBP/PDF), maksimal `MAX_UPLOAD_MB`, nama berkas diacak.
- Password `bcrypt` (12 rounds), JWT 7 hari, rate limit pada auth/order/komentar.
- Verifikasi admin tercatat di `audit_logs`.

---

## ⚠️ Catatan

- **SMTP kosong** → tautan verifikasi & reset password dicetak di console server (mode development).
- **Nilai `.env` yang mengandung `#` harus dikutip**, mis. `SUPER_ADMIN_PASSWORD="Admin#12345"`, karena dotenv menganggap `#` sebagai komentar.
- **Deploy:** frontend statis bisa ke Netlify, tetapi API butuh host Node (Railway/Fly/VPS). Arahkan `data-url` (disuntik otomatis dari `APP_URL`) ke host API. Deploy Netlify all-in-one tidak bisa menjalankan SQLite + Express.
- Langganan kedaluwarsa diproses otomatis tiap 6 jam (`server/jobs/expire-subscriptions.js`).

---

## 📜 Credit & Lisensi

Template asli oleh [dewanakl](https://github.com/dewanakl/undangan). Aset visual dari Pixabay.
Dirilis di bawah [MIT License](LICENSE).

# Sistem Pengumuman Kelulusan Sekolah

Aplikasi web **enterprise-grade** untuk pengumuman kelulusan sekolah: siswa mengecek status
kelulusan dengan **NISN + Token**, dan admin mengelola data siswa, kelulusan, notifikasi WhatsApp,
serta keamanan melalui panel admin yang modern.

Semua fitur inti benar-benar berfungsi dan telah diuji end-to-end terhadap PostgreSQL.

---

## ✨ Fitur Utama

### Halaman Siswa (publik)
- Login dengan **NISN (10 digit) + Token (16 karakter)**
- Hasil **LULUS / TIDAK LULUS** dengan animasi (Framer Motion), dark/light mode, loading state
- Untuk yang LULUS: Nama, Kelas, Jurusan, Nilai, Nomor SK, Tanggal Kelulusan, pesan kepala sekolah
- **Unduh Surat Kelulusan (PDF)** dengan **QR verification**
- Halaman verifikasi publik `/verify/<id>` untuk memindai keaslian sertifikat
- Pengumuman terkunci otomatis hingga tanggal & jam yang dikonfigurasi

### Panel Admin
- **Dashboard**: total siswa, jumlah lulus / tidak lulus, login hari ini, visitor realtime, tingkat
  kelulusan, grafik tren login (14 hari) & kelulusan per jurusan
- **Kelola Siswa**: cari, filter, paginasi, tandai LULUS/TIDAK LULUS, reset token, **export Excel/CSV/PDF**
- **Kelulusan**: menandai LULUS otomatis men-generate Nomor SK, QR, Verification ID, PDF, dan
  mengantre notifikasi WhatsApp
- **WhatsApp**: statistik antrian, riwayat, retry gagal, uji kirim
- **Log & Audit**: audit log, login history, security log, activity log
- **Pengaturan**: nama sekolah, jadwal pengumuman
- **RBAC**: SUPER_ADMIN, ADMIN, OPERATOR, VIEWER dengan permission granular

### Sistem Kelulusan (otomatis saat status = LULUS)
1. Generate **Nomor SK** (`421/SK-LULUS/<tahun>/<urut>`)
2. Generate **Verification ID** + tanda tangan HMAC
3. Generate **QR Code** (menautkan ke halaman verifikasi)
4. Generate **Surat Kelulusan PDF**
5. **Antre pesan WhatsApp** ke nomor siswa
6. Catat **Audit Log**

---

## 🧱 Teknologi

| Layer     | Stack |
|-----------|-------|
| Frontend  | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Framer Motion, TanStack Query, Recharts, next-themes, Sonner |
| Backend   | NestJS 10, TypeScript, Prisma ORM, JWT + Refresh Token, RBAC, Zod, Argon2 |
| Database  | PostgreSQL 16 (migration + seeder Prisma) |
| WhatsApp  | Baileys (self-hosted) **atau** Meta WhatsApp Cloud API — dapat dipilih via env |
| Infra     | Docker, Docker Compose, Nginx reverse proxy |

---

## 📁 Struktur Folder

```
.
├── apps/
│   ├── api/                    # NestJS backend
│   │   ├── prisma/
│   │   │   ├── schema.prisma    # 20+ tabel dengan relasi, index, enum
│   │   │   ├── migrations/      # migration Prisma
│   │   │   └── seed.ts          # seeder: roles, permissions, admin, siswa
│   │   └── src/
│   │       ├── auth/            # login, refresh, logout, 2FA, brute-force
│   │       ├── students/        # CRUD, bulk, import/export Excel/CSV/PDF
│   │       ├── graduation/      # pipeline LULUS, sertifikat, QR
│   │       ├── whatsapp/        # queue, retry, provider (baileys/cloud)
│   │       ├── public/          # login siswa, verify, download SK
│   │       ├── dashboard/       # statistik & grafik
│   │       ├── users/ academic/ settings/ audit/
│   │       └── common/          # crypto, guards, pipes, decorators, filters
│   └── web/                    # Next.js frontend
│       └── src/
│           ├── app/            # /, /login, /admin/*, /verify/[id]
│           ├── components/     # UI + result card + theme toggle
│           ├── hooks/  └ lib/  # useAuth, api client, utils
├── nginx/nginx.conf
├── docker-compose.yml
├── .env.example
└── docs/DEPLOYMENT.md
```

---

## 🚀 Menjalankan dengan Docker (Production-Ready)

```bash
# 1. Siapkan environment
cp .env.example .env
# Edit .env — WAJIB ganti secret:
#   openssl rand -base64 48   -> JWT_ACCESS_SECRET / JWT_REFRESH_SECRET
#   openssl rand -hex 32      -> ENCRYPTION_KEY

# 2. Build & jalankan seluruh stack
docker compose up -d --build

# 3. Jalankan seeder (roles, permissions, admin, majors/classes, siswa contoh)
docker compose exec api npm run prisma:seed:prod

# 4. Buka aplikasi
#   Siswa  : http://localhost/
#   Admin  : http://localhost/login
```

Migration otomatis dijalankan saat container `api` start (`prisma migrate deploy`).

Kredensial admin default berasal dari `.env` (`SEED_ADMIN_*`). **Ganti setelah login pertama.**

---

## 💻 Menjalankan Lokal (Development)

Prasyarat: Node.js 22+, PostgreSQL 16.

```bash
# --- Backend ---
cd apps/api
cp ../../.env.example .env          # sesuaikan DATABASE_URL ke Postgres lokal
npm install
npx prisma migrate dev              # buat & terapkan migration
npm run prisma:seed                 # isi data awal
npm run start:dev                   # http://localhost:4000/api

# --- Frontend (terminal lain) ---
cd apps/web
npm install --legacy-peer-deps
npm run dev                         # http://localhost:3000
```

---

## 📲 Konfigurasi WhatsApp

Pilih provider di `.env`:

- **Baileys** (`WHATSAPP_PROVIDER=baileys`): self-hosted, gratis. Saat pertama aktif, QR pairing
  dicetak di log container `api` — scan dengan WhatsApp. Sesi tersimpan di volume `apistorage`.
  Install dependency opsional: `npm i @whiskeysockets/baileys` (sudah terdaftar sebagai
  `optionalDependencies`).
- **Cloud API** (`WHATSAPP_PROVIDER=cloud`): isi `WHATSAPP_CLOUD_TOKEN` dan `WHATSAPP_CLOUD_PHONE_ID`
  dari Meta.

Set `WHATSAPP_ENABLED=true` untuk mengaktifkan worker antrian (cron tiap 30 detik, retry dengan
exponential backoff hingga 5x).

---

## 🔐 Keamanan yang Diterapkan

- JWT access token + **refresh token dengan rotasi & deteksi reuse** (anti replay)
- **Single session** — login baru mencabut sesi lama; setiap request memvalidasi sesi di DB
- Password **Argon2id**; kolom sensitif (secret 2FA) dienkripsi **AES-256-GCM**
- **RBAC** role + permission (guard global)
- **Rate limiting** (Throttler) + **anti brute-force** (lockout 5 gagal / 15 menit) + Nginx limit
- **Helmet + CSP**, **CORS** dibatasi origin, cookie **HttpOnly + Secure + SameSite=strict**
- Validasi & sanitasi **Zod** dengan `.strict()` → **anti mass-assignment**
- IP / User-Agent / **device fingerprint** logging; audit log immutable
- Verifikasi sertifikat via **HMAC signature** (timing-safe) → anti pemalsuan & enumeration

Detail lengkap: [`docs/SECURITY.md`](docs/SECURITY.md).

---

## 🗄️ Skema Database (ringkas)

`users`, `admins`, `roles`, `permissions`, `role_permissions`, `students`, `graduations`,
`majors`, `classes`, `announcements`, `whatsapp_queue`, `whatsapp_logs`, `sessions`, `tokens`,
`login_history`, `failed_login`, `audit_log`, `activity_logs`, `settings`, `api_keys`, `backups`
— semua dengan foreign key, index, dan enum. Lihat `apps/api/prisma/schema.prisma`.

---

## 📌 Catatan

- Seeder mengisi **100 siswa dari roster nyata** (50 putra + 50 putri), masing-masing dengan NISN
  10 digit & token 16 karakter yang unik, tersebar merata ke 8 kelas. Untuk menambah/mengubah,
  edit `MALE_NAMES`/`FEMALE_NAMES` di `apps/api/prisma/seed.ts` atau gunakan fitur **Import
  Excel/CSV** (format kolom: `NISN, NIS, Nama, Kelas, Jurusan, JK, WhatsApp, Email`).
- Token siswa dapat dilihat/di-reset dari panel admin dan diekspor untuk dibagikan.

Lisensi: MIT.

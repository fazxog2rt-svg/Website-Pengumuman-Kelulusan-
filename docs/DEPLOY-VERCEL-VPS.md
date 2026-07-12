# Deploy: Frontend di Vercel + Backend & Database di VPS

Arsitektur ini: **Next.js → Vercel**, **NestJS + Postgres → VPS kamu**.

```
┌─ Vercel ───────────────────────┐        ┌─ VPS (xterastore.web.id) ─────────┐
│ Next.js frontend               │  HTTPS │ api.xterastore.web.id  (NestJS)   │
│ kelulusan.xterastore.web.id    │ ─────► │ Postgres 16 (internal)            │
└────────────────────────────────┘        └───────────────────────────────────┘
```

> Penting: gunakan **custom domain Vercel di bawah domain yang sama** dengan API
> (`*.xterastore.web.id`) agar cookie login/refresh berjalan mulus.

---

## Bagian 1 — VPS: Database + Backend API

### 1. Clone & konfigurasi
```bash
git clone -b claude/graduation-announcement-system-ohwkp9 \
  https://github.com/fazxog2rt-svg/Website-Pengumuman-Kelulusan-.git
cd Website-Pengumuman-Kelulusan-
cp .env.example .env
nano .env
```

Isi `.env` (nilai penting):
```env
POSTGRES_USER=graduation
POSTGRES_PASSWORD=CdN3PVPj4CSklzVrlBK64Xg
POSTGRES_DB=graduation

JWT_ACCESS_SECRET=Qr5wjf10pWD+Z2c4BSdMKBLUlSdIoEUyXCCSCE6Dk2Nn20dW9cpadWmU0ad880ob
JWT_REFRESH_SECRET=CDwzoYOi+XW0Fd6z+O98j8vDiXv/CM2L440kanZveygUs3dRdNcjcbbpCDGqD7yW
ENCRYPTION_KEY=ba57bb3768ccd69b5ff41605bf069bc8901b887b71e8e9cf86c1bcfa2f1bee75

# Domain frontend (Vercel) — dipakai untuk CORS, cookie, QR & link PDF
CORS_ORIGIN=https://kelulusan.xterastore.web.id
PUBLIC_APP_URL=https://kelulusan.xterastore.web.id
COOKIE_DOMAIN=.xterastore.web.id

SCHOOL_NAME=Nama Sekolah
PRINCIPAL_NAME=Nama Kepala Sekolah
ANNOUNCEMENT_DATE=2026-05-05
ANNOUNCEMENT_TIME=08:00
TIMEZONE=Asia/Jakarta

WHATSAPP_PROVIDER=baileys
WHATSAPP_ENABLED=false

SEED_ADMIN_EMAIL=admin@xterastore.web.id
SEED_ADMIN_USERNAME=superadmin
SEED_ADMIN_PASSWORD=jjTVjvdxXr9hZn#Ok9
```

### 2. Jalankan (DB + API saja)
```bash
docker compose -f docker-compose.vps.yml up -d --build
docker compose -f docker-compose.vps.yml exec api npm run prisma:seed
curl http://127.0.0.1:4000/api/health     # {"status":"ok","db":"up"}
```
API sekarang mendengarkan di `127.0.0.1:4000` (hanya lokal).

### 3. Ekspos API ke `api.xterastore.web.id` + SSL
Tambahkan subdomain di reverse proxy VPS kamu (Nginx / Nginx Proxy Manager),
arahkan ke `http://127.0.0.1:4000`, lalu pasang SSL (Let's Encrypt).

Contoh Nginx manual:
```nginx
server {
    server_name api.xterastore.web.id;
    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    listen 80;
}
# lalu: sudo certbot --nginx -d api.xterastore.web.id
```
Uji: `curl https://api.xterastore.web.id/api/health`

---

## Bagian 2 — Vercel: Frontend

### 1. Import project
- Vercel → **Add New → Project** → import repo `Website-Pengumuman-Kelulusan-`.
- Pilih branch `claude/graduation-announcement-system-ohwkp9`.
- **Root Directory**: `apps/web`  ← WAJIB (ini monorepo).
- Framework: **Next.js** (auto). Build & Install command biarkan default
  (`.npmrc` sudah mengaktifkan `legacy-peer-deps`).

### 2. Environment Variable (di Vercel)
| Key | Value |
|-----|-------|
| `NEXT_PUBLIC_API_URL` | `https://api.xterastore.web.id` |

### 3. Deploy, lalu pasang custom domain
- Setelah deploy sukses → **Settings → Domains** → tambahkan
  `kelulusan.xterastore.web.id` dan ikuti instruksi DNS (CNAME ke Vercel).

Cara kerjanya: browser hanya memanggil domain frontend (`/api/...`), lalu
Next.js **rewrite** ke `https://api.xterastore.web.id`. Jadi dari sisi browser
semua first-party → cookie & login mulus.

---

## Checklist akhir
- [ ] `https://api.xterastore.web.id/api/health` → `ok`
- [ ] `https://kelulusan.xterastore.web.id/` → halaman cek kelulusan tampil
- [ ] `https://kelulusan.xterastore.web.id/login` → login admin berhasil
- [ ] DNS: `kelulusan` (CNAME → Vercel), `api` (A → IP VPS)
- [ ] `.env` VPS: `CORS_ORIGIN` & `PUBLIC_APP_URL` = domain frontend, `COOKIE_DOMAIN=.xterastore.web.id`
- [ ] Ganti password admin setelah login pertama

## Update aplikasi nanti
```bash
# VPS
git pull && docker compose -f docker-compose.vps.yml up -d --build
# Vercel: otomatis re-deploy tiap push ke branch
```

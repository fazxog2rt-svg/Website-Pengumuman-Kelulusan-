# Deployment Guide

Panduan menjalankan aplikasi di lingkungan produksi menggunakan Docker + Nginx.

## 1. Prasyarat Server
- Docker Engine 24+ dan Docker Compose plugin
- Domain mengarah ke server (untuk HTTPS)
- Port 80 (dan 443 untuk TLS) terbuka

## 2. Konfigurasi Environment
```bash
cp .env.example .env
```
Wajib diubah untuk produksi:
| Variabel | Cara generate |
|----------|---------------|
| `POSTGRES_PASSWORD` | password kuat |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | `openssl rand -base64 48` |
| `ENCRYPTION_KEY` | `openssl rand -hex 32` (64 hex chars) |
| `CORS_ORIGIN`, `PUBLIC_APP_URL`, `COOKIE_DOMAIN` | domain publik Anda |
| `SEED_ADMIN_PASSWORD` | password admin awal |

## 3. Build & Start
```bash
docker compose up -d --build
docker compose ps           # pastikan semua service "healthy/up"
```
Container `api` otomatis menjalankan `prisma migrate deploy` saat start.

## 4. Seed Data Awal
```bash
docker compose exec api npm run prisma:seed:prod
```
Membuat roles, permissions, user admin, majors/classes, dan siswa contoh.

## 5. HTTPS (disarankan)
1. Dapatkan sertifikat (mis. Let's Encrypt / certbot) → simpan `fullchain.pem` & `privkey.pem`.
2. Letakkan di `nginx/certs/`, mount di `docker-compose.yml` (uncomment baris `certs`).
3. Uncomment blok `server { listen 443 ssl ... }` di `nginx/nginx.conf`.
4. Buka port 443 di `docker-compose.yml`.
5. `docker compose up -d nginx`.

## 6. Backup Database
```bash
docker compose exec postgres pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" > backup_$(date +%F).sql
```
Restore:
```bash
cat backup.sql | docker compose exec -T postgres psql -U "$POSTGRES_USER" "$POSTGRES_DB"
```

## 7. Update Aplikasi
```bash
git pull
docker compose up -d --build
```

## 8. Import Data Siswa Nyata
Panel admin → Kelola Siswa → Import. Format kolom header:
`NISN | NIS | Nama | Kelas | Jurusan | JK | WhatsApp | Email`
(`Kelas` & `Jurusan` harus cocok dengan yang ada di database; `JK` = L/P).

## Troubleshooting
- **API restart terus**: cek `docker compose logs api` — biasanya `DATABASE_URL` / secret salah.
- **WhatsApp tidak terkirim**: pastikan `WHATSAPP_ENABLED=true` dan provider terkonfigurasi;
  untuk Baileys scan QR di `docker compose logs -f api`.
- **CORS error**: `CORS_ORIGIN` harus sama persis dengan origin frontend.

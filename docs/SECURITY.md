# Security Overview

Ringkasan kontrol keamanan yang diimplementasikan.

## Autentikasi & Sesi
- **Argon2id** untuk hashing password (memoryCost tinggi).
- **JWT access token** (default 15 menit) + **refresh token** (default 7 hari) berbasis sesi DB.
- **Rotasi refresh token**: setiap refresh mencabut sesi lama dan menerbitkan yang baru.
- **Deteksi reuse / replay**: refresh token yang sudah dicabut → seluruh sesi user dicabut + audit.
- **Single session**: login baru mencabut sesi aktif sebelumnya.
- Setiap request memverifikasi sesi masih aktif (bukan sekadar signature JWT) → **revokable**.
- **2FA (TOTP)** opsional; secret disimpan terenkripsi AES-256-GCM.

## Proteksi Endpoint
- **RBAC** global guard: role (`SUPER_ADMIN`/`ADMIN`/`OPERATOR`/`VIEWER`) + permission granular.
- Semua endpoint admin memerlukan Authorization; endpoint publik ditandai eksplisit `@Public()`.
- **Rate limiting** aplikasi (Throttler) — login 5/menit/IP — plus rate limit di Nginx.
- **Anti brute-force**: 5 kegagalan dalam 15 menit → lockout sementara, dicatat di `failed_login`.

## Validasi & Data
- **Zod** dengan `.strict()`/`.strip()` pada semua input → cegah **mass-assignment** & payload liar.
- Prisma (parameterized queries) → **anti SQL injection**.
- Verifikasi kepemilikan pada aksi (mis. login siswa butuh NISN **dan** token yang cocok) →
  mengurangi **IDOR / enumeration**.

## Kriptografi
- **AES-256-GCM** untuk enkripsi kolom sensitif.
- **HMAC-SHA256** untuk lookup token deterministik & tanda tangan verifikasi sertifikat
  (dibandingkan secara **timing-safe**) → anti pemalsuan QR.
- Refresh token disimpan sebagai hash (HMAC), bukan plaintext.

## Header & Transport
- **Helmet** + **Content-Security-Policy** ketat.
- **CORS** dibatasi ke origin frontend, `credentials: true`.
- Cookie: **HttpOnly**, **Secure** (produksi), **SameSite=strict** → mitigasi CSRF.
- Header keamanan tambahan di Nginx (X-Frame-Options DENY, nosniff, Referrer-Policy).

## Audit & Observability
- **Audit log** immutable untuk aksi penting (CRUD siswa, kelulusan, login, dsb).
- **Login history**, **security log** (failed login), **activity log**.
- Logging IP, User-Agent, dan **device fingerprint**.

## Catatan Anti-DevTools
Manipulasi client-side (inspect element, devtools) tidak dapat dicegah sepenuhnya di sisi browser;
karena itu **semua otorisasi & validasi ditegakkan di server**. Tidak ada rahasia atau logika
kelulusan yang bergantung pada kode client.

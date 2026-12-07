# Laporan tahap 1 autentikasi tiket lokal

Tahap 1 selesai pada branch `feat/lup-booking-platform`, dasar `1bf6a3a`. Tidak ada commit/push/deploy sebagai bagian pengerjaan ini. Next.js 16.4.6 dan Prisma 6.19.0 dipertahankan. Better Auth tidak ditambahkan, sesuai rencana yang disetujui.

## Perilaku akhir

- Pendaftaran nama/email/WhatsApp/sandi menyimpan hash scrypt dan mengirim OTP ke Mailpit tanpa menerbitkan sesi.
- OTP enam digit, HMAC dengan secret environment, berlaku lima menit, maksimal lima percobaan, jeda kirim ulang 60 detik. Kirim ulang mengganti kode lama. Verifikasi atomik menghapus kode; kode tidak bisa dipakai ulang.
- Akun lama tidak dihapus atau diverifikasi oleh migrasi, WhatsApp tetap nullable. Sesi lama untuk email yang belum terverifikasi ditolak. Reset sandi tidak melewati verifikasi OTP.
- Login dan OTP dibatasi per email/IP. Pengembangan hanya menerima SMTP loopback; runner memaksa database khusus dan menonaktifkan pengiriman eksternal.
- CLI membuat akun STAFF/ADMIN dengan sandi dari stdin dan dapat menonaktifkan akun sambil mencabut semua sesi. Provisioning lewat HTTP dinonaktifkan.
- Logout pengunjung dan staf mencabut sesi database. Pengunjung tidak dapat membaca pesanan atau mengubah profil akun lain.

## Perubahan admin-access.ts

Import `isAuthed` dari `crm/auth` dan fallback akses CRM dihapus. `isTicketAdmin()` hanya membaca cookie `lup_staff`, lalu `ticketAdminSession()` memeriksa sesi belum kedaluwarsa, akun aktif, dan peran `ADMIN` dari database. Cookie CRM valid, cookie pengunjung, gate STAFF dan staf nonaktif tidak memberikan akses admin tiket.

Halaman admin mengarahkan akses yang ditolak ke login petugas `/admin/check-in`. Pada respons streaming Next.js, redirect dapat dibawa dalam payload HTTP 200; tes memeriksa instruksi redirect server, bukan hanya status HTTP. Endpoint data tetap menolak akses tanpa sesi admin tiket.

## Hasil verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| Schema Prisma | PASS; validasi dan generate client |
| Migrasi | PASS; delapan migrasi pada database lokal khusus, termasuk satu migrasi OTP baru |
| Integrasi autentikasi | 17/17 PASS, termasuk SMTP Mailpit nyata, OTP concurrent replay, rate limit dan CLI |
| Browser/HTTP | 9/9 PASS; registrasi mobile, OTP Mailpit, login, ownership, CRM, peran staf, logout, limit login, batas host |
| TypeScript | PASS: `npx tsc --noEmit --incremental false` |
| Lint file tahap 1 | PASS |
| Lint seluruh repo | FAIL: tiga error lama dan 30 warning; error pada dua file undangan Angklung Pride, tidak diubah |
| Build produksi lokal | PASS: `npm run ticketing:local -- build`, folder `.next-auth-build` |
| `git diff --check` | PASS |
| proxy.ts / docs/subdomain-setup.md | Hash sama dengan HEAD |

Build masih mengeluarkan warning metadata themeColor lama. Lint repo tidak dinyatakan bersih. Detail hasil dan fingerprint file: [verification.json](booking/evidence/auth-local/verification.json). Bukti browser: [browser-results.json](booking/evidence/auth-local/browser-results.json), [OTP mobile](booking/evidence/auth-local/otp-mobile.png), [akun mobile](booking/evidence/auth-local/account-mobile.png).

Runner tes lama yang memakai database lain tidak dijalankan karena batasan hanya database ticketing_auth_local. Data fixture pada tes integrasi/browser dibersihkan berdasarkan ID/email unik run, bukan menghapus seluruh tabel. Counter IP endpoint auth pada database lokal dibersihkan terbatas untuk pengulangan browser test.

## Menjalankan dan keputusan tahap berikutnya

Panduan layanan, CLI, environment dan batas lokal: [ticketing-auth-local.md](ticketing-auth-local.md).

- Pengunjung: http://ticket.localhost:3001/daftar
- Masuk: http://ticket.localhost:3001/masuk
- Staf/admin: http://app.localhost:3001/admin/check-in
- Email uji: http://127.0.0.1:18025

Server pengembangan workspace pada port 3000 tidak dihentikan atau ditimpa. Server uji autentikasi memakai port 3001 dan folder build terpisah. PostgreSQL/Mailpit lokal tetap tersedia untuk review; gunakan perintah down pada panduan untuk menghentikannya. Akun staf fixture tes dibersihkan; buat akun review dengan CLI.

Tidak mengakses VPS atau mengubah Nginx, proxy, dokumen subdomain, katalog, kapasitas atau alur Midtrans. Sebelum tahap 2 diperlukan kategori/harga, jadwal, kuota, aturan kunjungan/instansi, dan persetujuan integrasi kewajiban WhatsApp akun lama saat pemesanan pertama. Metode pembayaran sudah ditetapkan Midtrans; Xendit tidak dipakai.

## Daftar file ditambah/diubah

- `.env.example`
- `.gitignore`
- `app/(site)/(ticket-portal)/masuk/page.tsx`
- `app/(site)/(ticket-portal)/masuk/verifikasi/page.tsx`
- `app/(site)/admin/tiket/katalog/page.tsx`
- `app/(site)/admin/tiket/page.tsx`
- `app/(site)/api/staff/session/route.ts`
- `app/(site)/api/staff/users/route.ts`
- `app/(site)/api/ticketing/auth/[action]/route.ts`
- `app/(site)/api/ticketing/profile/route.ts`
- `components/ticketing/EmailOtpForm.tsx`
- `components/ticketing/ProfileForm.tsx`
- `components/ticketing/VisitorAuthForm.tsx`
- `docs/booking/evidence/auth-local/account-mobile.png`
- `docs/booking/evidence/auth-local/browser-results.json`
- `docs/booking/evidence/auth-local/otp-mobile.png`
- `docs/ticketing-auth-local.md`
- `eslint.config.mjs`
- `lib/ticketing/admin-access.ts`
- `lib/ticketing/auth-rate-limit.ts`
- `lib/ticketing/booking-origin.ts`
- `lib/ticketing/db.ts`
- `lib/ticketing/email-otp.ts`
- `lib/ticketing/email.ts`
- `lib/ticketing/http.ts`
- `lib/ticketing/local-config.ts`
- `lib/ticketing/password-reset.ts`
- `lib/ticketing/staff-auth.ts`
- `lib/ticketing/visitor-auth.ts`
- `package-lock.json`
- `package.json`
- `prisma/migrations/20261207090000_visitor_email_otp/migration.sql`
- `prisma/schema.prisma`
- `scripts/lib/ticketing-local-env.mjs`
- `scripts/test-ticketing-auth-browser.mjs`
- `scripts/ticketing-auth-cleanup.mjs`
- `scripts/ticketing-local.mjs`
- `scripts/ticketing-user.mjs`
- `tests/ticketing-auth.test.ts`
- `tests/ticketing-orders.test.ts`
- `tsconfig.booking-tests.json`
- `tsconfig.json`
- `docs/ticketing-auth-local-report.md`
- `docs/booking/evidence/auth-local/verification.json`

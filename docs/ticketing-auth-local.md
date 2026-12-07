# Autentikasi tiket — tahap 1 lokal

Target branch `feat/lup-booking-platform`, dasar `1bf6a3a`. Next.js 16.4.6, Prisma 6.19.0; autentikasi mempertahankan scrypt dan sesi database. Better Auth tidak ditambahkan. Pembayaran yang sudah ada tetap Midtrans; tidak ada pekerjaan katalog, kapasitas, keranjang atau pembayaran dalam tahap ini.

## Layanan dan menjalankan aplikasi

PostgreSQL 18 lokal sudah tersedia pada mesin pengerjaan. Untuk mesin lain, set `TICKETING_LOCAL_PG_BIN` ke direktori bin PostgreSQL yang memiliki `initdb`, `pg_ctl`, `psql` dan `createdb`. Skrip memakai cluster khusus dalam `.local/ticketing-auth/postgres`, bind `127.0.0.1:55432`, database **ticketing_auth_local**, dengan autentikasi password untuk koneksi TCP. Koneksi maintenance ke database bawaan PostgreSQL hanya dipakai untuk membuat database ini; seluruh data aplikasi dan tes memakai ticketing_auth_local.

Mailpit dijalankan sebagai binari resmi, bukan layanan sistem. Unduh arsip untuk OS/arsitektur Anda dari https://github.com/axllent/mailpit/releases dan ekstrak `mailpit` ke `.local/ticketing-auth/bin/mailpit`, atau set `TICKETING_MAILPIT_BIN` ke binari yang tersedia. Mesin pengerjaan memakai Mailpit v1.29.0 darwin-amd64. SMTP bind `127.0.0.1:11025`, UI bind `127.0.0.1:18025`. Jangan mengaktifkan SMTP relay/forwarding pada instance pengujian.

```sh
npm ci
npm run ticketing:local -- up
npm run ticketing:local -- migrate
npm run ticketing:local -- dev
```

- Pengunjung: http://ticket.localhost:3001/daftar dan `/masuk`.
- Alternatif lokal: http://localhost:3001/daftar.
- Staf gate/admin: http://app.localhost:3001/admin/check-in.
- Admin tiket: http://app.localhost:3001/admin/tiket.
- Mailpit: http://127.0.0.1:18025.

Gunakan akun tiket yang dibuat dengan CLI untuk halaman admin tiket. Login CRM tidak memberikan akses. Halaman login petugas berada di jalur check-in yang sudah ada; tidak menambah routing di proxy. Jika OS tidak mengenali `*.localhost`, ikuti pemetaan loopback dalam docs/subdomain-setup.md tanpa mengubah konfigurasi VPS.

Skrip menghasilkan password database, secret OTP dan secret lokal di `.local/ticketing-auth/secrets.json` (mode 0600), bukan dalam `.env.example`. Variabel `TICKETING_OTP_SECRET` wajib minimal 32 karakter acak dan tidak boleh placeholder. Dalam runner lokal, nilainya dimasukkan ke environment proses. Jangan membagikan file secret atau email Mailpit.

Runner tidak memuat `.env` bersama. Ia mengatur **ketiga** `DATABASE_URL`, `POSTGRES_URL`, `DATABASE_URL_UNPOOLED` ke database lokal yang sama sebelum Next.js memuat `.env.local`, serta mematikan gateway dan Google untuk pengujian tahap 1. Penjagaan mode `TICKETING_AUTH_LOCAL` menolak host, port, nama database atau query koneksi lain. Origin HTTP localhost untuk build produksi hanya diizinkan dalam mode lokal yang lolos penjagaan database. Ini tidak mengubah proxy atau aturan subdomain.

Folder build dev `.next-auth-local` dan build produksi `.next-auth-build` terpisah dari `.next`, sehingga server workspace lain tidak ditimpa. Hentikan server dengan Ctrl+C. Hentikan PostgreSQL/Mailpit dengan:

```sh
npm run ticketing:local -- down
```

Tidak ada perintah reset database dalam runner. Jangan menjalankan skrip migrasi/seed lama dengan environment produksi untuk pekerjaan ini.

## Akun dan verifikasi

1. Daftar memakai nama, email, WhatsApp dan sandi minimal 12 karakter.
2. Pendaftaran menyimpan hash sandi dan mengirim kode ke Mailpit; **tidak membuat sesi**.
3. Kode enam digit disimpan sebagai HMAC-SHA256 dengan secret environment, berlaku lima menit, maksimal lima percobaan. Percobaan salah tetap tercatat meskipun verifikasi gagal.
4. Kirim ulang setelah 60 detik mengganti hash lama dan mereset percobaan kode baru. Pengiriman gagal membatalkan perubahan kode pada transaksi.
5. Verifikasi yang berhasil menghapus OTP dan mengisi `emailVerifiedAt` secara atomik; tiga permintaan bersamaan tidak dapat memakai kode yang sama lebih dari sekali.
6. Setelah verifikasi, masuk kembali dengan sandi. Logout menghapus token pada database dan cookie browser.

Akun lama tidak dihapus dan tidak ditandai terverifikasi oleh migrasi. WhatsApp akun lama tetap NULL. Login dengan sandi yang benar mengarahkan akun belum terverifikasi ke halaman OTP. Sesi lama yang belum terverifikasi juga tidak dapat dipakai. Reset kata sandi tidak lagi otomatis memverifikasi email. Google tidak diaktifkan oleh runner lokal tahap 1.

Profil menyediakan pengisian WhatsApp bagi akun lama; kewajiban pengisian saat pemesanan pertama perlu dihubungkan pada tahap pemesanan selanjutnya. Tidak ada nomor buatan yang diisikan.

## Rate limit dan email

Semua batas menggunakan counter database atomik. Request OTP dan verifikasi dibatasi **per email serta IP**. Login pengunjung dan staf juga dibatasi per email/IP. OTP salah tidak membatalkan kenaikan counter atau jumlah percobaan.

Di localhost tanpa reverse proxy, Next Request tidak menyediakan socket IP terpercaya. Seluruh koneksi langsung memakai satu bucket IP konservatif; header `X-Real-IP`/`X-Forwarded-For` dari klien tidak dipercaya. Runner memaksa `TICKETING_TRUST_PROXY=false`. Konfigurasi proxy tepercaya untuk produksi tetap pekerjaan terpisah yang menunggu persetujuan.

- Login pengunjung: 10/email/15 menit, 30/bucket IP/15 menit.
- Login staf: 10/email/15 menit, 20/bucket IP/15 menit.
- Kirim OTP: 5/email/15 menit, 20/bucket IP/15 menit, ditambah jeda kode 60 detik.
- Verifikasi OTP: 10/email/15 menit, 30/bucket IP/15 menit, maksimal lima percobaan per kode.

Transport email pengembangan selalu Mailpit loopback. Host SMTP berupa domain eksternal, IP LAN, URL atau port lain ditolak. `localhost` dipetakan ke IP literal 127.0.0.1 sebelum koneksi. Konfigurasi Resend yang kebetulan ada di `.env.local` tidak dipakai dalam mode pengembangan atau runner lokal. Produksi OTP belum diaktifkan pada tahap ini.

OTP terpakai dihapus langsung. OTP kedaluwarsa dibersihkan saat request/verifikasi (maksimal 500 baris per panggilan), dan dapat dibersihkan manual:

```sh
npm run ticketing:local -- cleanup
```

## CLI petugas

```sh
npm run ticketing:local -- user create --email=gate@lembur.test --name="Petugas Gate" --role=STAFF
npm run ticketing:local -- user create --email=admin@lembur.test --name="Admin Tiket" --role=ADMIN
npm run ticketing:local -- user disable --email=gate@lembur.test
```

Perintah create meminta satu baris sandi lewat stdin; terminal menyembunyikan pengetikan. Sandi tidak boleh ditulis sebagai argumen CLI. Untuk otomasi, pipe melalui pengelola secret atau file privat. Create tidak menimpa akun dengan email yang sama. Disable menonaktifkan akun dan menghapus semua sesi stafnya. Perubahan CLI dicatat dalam AuditLog.

Pembuatan/pengubahan akun melalui POST `/api/staff/users` dinonaktifkan; GET tetap memerlukan admin tiket. UI pembuatan akun lama tidak ditampilkan pada halaman katalog. Modul CMS/CRM tidak digunakan sebagai antarmuka akun tiket.

## Pemeriksaan

```sh
npm run test:ticketing-auth
npm run test:ticketing-auth-browser
npx tsc --noEmit --incremental false
npm run lint
npm run ticketing:local -- build
```

Browser test memerlukan Chromium: `npx playwright install chromium`. Jalankan server dev lokal terlebih dahulu. Tes memakai alamat yang sama dan menghapus hanya fixture unik milik run tersebut; tidak menghapus seluruh tabel. Agar dapat diulang dalam jendela rate limit yang sama, tes browser membersihkan hanya counter bucket IP langsung untuk endpoint autentikasi pada database lokal ini; bucket email akun lain tetap dipertahankan.

Tes lama di `scripts/test-ticketing.mjs` memakai database disposable lain, sehingga **tidak dijalankan** dalam pekerjaan yang membatasi database hanya ticketing_auth_local. Fixture auth pada tests/ticketing-orders.test.ts disesuaikan dengan syarat WhatsApp dan verifikasi, tanpa mengubah perilaku pembayaran.

## Batas tahap dan keputusan berikutnya

VPS, Nginx, proxy.ts dan docs/subdomain-setup.md tidak diubah. Tidak membuat jenis tiket, jadwal, kapasitas, keranjang, alur pembayaran, gelang, refund, akomodasi atau offline.

Sebelum tahap 2 perlu harga/kategori, jadwal, kuota, aturan kunjungan dan nama instansi. Midtrans sudah dipilih; aktivasi/configuration pembayaran tetap tahap berikutnya. Pengiriman email sungguhan dan routing produksi menunggu persetujuan terpisah.

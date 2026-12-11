# Panduan Demo Lokal — Portal Tiket Hijau

Panduan ini menjalankan portal hijau dari worktree integrasi
`/Users/udan/Documents/lembur.udjo/.worktrees/public-portal-reconcile`
dengan PostgreSQL lokal terisolasi. Tidak ada koneksi ke Midtrans, staging,
atau database produksi.

## 0. Prasyarat

- Node.js dan `npm` (worktree memakai `node_modules` bersama repo utama).
- PostgreSQL lokal (Homebrew PostgreSQL 18):
  `/usr/local/opt/postgresql@18/bin`. Server lokal boleh memakai port `5432`.

## 1. Direktori kerja

```bash
cd /Users/udan/Documents/lembur.udjo/.worktrees/public-portal-reconcile
```

## 2. Buat database lokal terisolasi

Nama database wajib `lembur_ticket_demo`. Script demo menolak nama lain.

```bash
/usr/local/opt/postgresql@18/bin/createdb -h 127.0.0.1 -p 5432 lembur_ticket_demo
```

Jika database sudah ada, `createdb` boleh gagal dengan pesan "already exists";
lanjutkan saja.

## 3. Buat `.env.local` (gitignored)

Jalankan dari direktori worktree. Nilai rahasia dibuat acak, bukan kredensial
produksi.

```bash
cd /Users/udan/Documents/lembur.udjo/.worktrees/public-portal-reconcile
TICKETING_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
TICKETING_CRON_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
PAYLOAD_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
CRM_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
AUTH_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
cat > .env.local <<EOF
DATABASE_URL="postgresql://$USER@127.0.0.1:5432/lembur_ticket_demo"
POSTGRES_URL="postgresql://$USER@127.0.0.1:5432/lembur_ticket_demo"
DATABASE_URL_UNPOOLED="postgresql://$USER@127.0.0.1:5432/lembur_ticket_demo"

TICKETING_SANDBOX_ENABLED="true"
TICKETING_SALES_APPROVED="true"
TICKETING_DEMO_PAYMENT="true"
TICKETING_SECRET="$TICKETING_SECRET"
TICKETING_CRON_SECRET="$TICKETING_CRON_SECRET"
TICKETING_TRUST_PROXY="false"
MIDTRANS_SERVER_KEY="SB-Mid-server-local-demo-not-a-real-key"
MIDTRANS_CLIENT_KEY="SB-Mid-client-local-demo-not-a-real-key"
MIDTRANS_IS_PRODUCTION="false"

BOOKING_PUBLIC_URL="http://localhost:3000"
BOOKING_REDIRECT_VERIFIED="false"
NEXT_PUBLIC_SHOW_COMING_SOON="false"

PAYLOAD_SECRET="$PAYLOAD_SECRET"
CRM_SECRET="$CRM_SECRET"
CRM_PASSWORD="local-demo-crm-password"
AUTH_SECRET="$AUTH_SECRET"
AUTH_URL="http://localhost:3000"

RESEND_API_KEY=""
EMAIL_FROM="Lembur Udjo <noreply@example.invalid>"
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
EOF
```

Jangan memakai `.env.local` dari worktree/repo utama: nilai Midtrans di sana
adalah kredensial produksi. `TICKETING_DEMO_PAYMENT=true` hanya berpengaruh jika
database tepat `lembur_ticket_demo` di `127.0.0.1`/`localhost` dan
`NODE_ENV` bukan `production`; flag ini melewati seluruh panggilan gateway.

## 4. Migrasi lokal

```bash
npm run db:migrate
```

Perintah ini hanya menerapkan migrasi ke schema `ticketing` di database
`lembur_ticket_demo`. Termasuk migrasi terbaru
`20261211100000_ticketing_capacity_ledger`.

## 5. Seed demo (schema terbaru)

Script ini sudah diverifikasi terhadap schema hasil integrasi. Jangan memakai
script demo dari worktree lama.

```bash
node --import tsx scripts/demo-setup.mjs
```

Hasil yang diharapkan:

- 3 produk aktif: Tiket Masuk Dewasa (Rp50.000), Tiket Masuk Anak (Rp30.000),
  Paket Pengalaman Budaya (Rp85.000).
- 42 sesi aktif: 14 hari ke depan, sesi 09:00, 13:00, 15:30, kuota 100.
- Kategori `kunjungan` aktif.

## 6. Jalankan Next.js

Gunakan `--webpack`: worktree ini memakai `node_modules` symlink, dan Turbopack
menolak root di luar worktree.

```bash
node_modules/.bin/next dev --webpack --hostname 127.0.0.1 --port 3000
```

Buka:

- Portal: http://localhost:3000/beranda-tiket
- Pilih tiket: http://localhost:3000/pilih-tiket?kategori=kunjungan
- Keranjang: http://localhost:3000/keranjang
- Checkout: http://localhost:3000/checkout
- Admin/check-in petugas: http://localhost:3000/admin/check-in
- Panel tiket: http://localhost:3000/admin/tiket

Hentikan server dengan `Ctrl+C`.

## 7. Akun demo

| Peran | Email | Kata sandi |
|---|---|---|
| Pengunjung | `demo@lemburudjo.test` | `Demo-Ticket-2026` |
| STAFF | `staff@lemburudjo.test` | `Staff-Ticket-2026` |
| ADMIN | `admin@lemburudjo.test` | `Admin-Ticket-2026` |
| MONITOR | `monitor@lemburudjo.test` | `Monitor-Ticket-2026` |

Pengunjung masuk lewat `/masuk`. Petugas masuk lewat form di
`/admin/check-in` (email + kata sandi petugas), lalu membuka `/admin/tiket`.
MONITOR hanya dapat membaca panel. Check-in tiket sandbox sengaja ditolak oleh
gate keamanan; demo ini fokus pada katalog, checkout, status, dan PDF.

## 8. Alur pemesanan sampai pembayaran simulasi

1. Masuk sebagai `demo@lemburudjo.test`.
2. Buka `/pilih-tiket?kategori=kunjungan`, pilih produk, tanggal, sesi, dan
   jumlah pengunjung. Klik **Tambahkan ke keranjang**.
3. Buka `/keranjang`, lanjut ke `/checkout`.
4. Isi nomor WhatsApp, centang persetujuan, klik **BAYAR DENGAN QRIS**, lalu
   **SUDAH SESUAI**. Pesanan dibuat dan diarahkan ke `/pesanan/LU-...`.
   Tidak ada request ke Midtrans karena `TICKETING_DEMO_PAYMENT=true`.
5. Tampilkan QR simulasi lalu selesaikan pembayaran dari terminal lain:

```bash
cd /Users/udan/Documents/lembur.udjo/.worktrees/public-portal-reconcile
node --import tsx scripts/demo-pay.mjs --qr
# refresh halaman /pesanan/LU-...
node --import tsx scripts/demo-pay.mjs
```

Untuk pesanan tertentu:

```bash
node --import tsx scripts/demo-pay.mjs --order=LU-xxxxxxxx --qr
node --import tsx scripts/demo-pay.mjs --order=LU-xxxxxxxx
```

Script mencetak URL status, halaman akun, dan PDF tiket. PDF juga dapat diunduh
dari tombol **Unduh e-ticket PDF** di halaman pesanan atau dari
`/api/ticketing/orders/LU-.../tickets` selama sesi pengunjung pemilik aktif.

## 9. Batasan

- Hanya database lokal `lembur_ticket_demo`; script menolak database lain.
- Tidak ada panggilan Midtrans, transaksi nyata, email, atau WhatsApp.
- Tidak ada perubahan VPS, staging, atau produksi.
- Untuk mengulang dari nol: hentikan server, lalu
  `dropdb -h 127.0.0.1 lembur_ticket_demo` dan ulangi langkah 2-5.

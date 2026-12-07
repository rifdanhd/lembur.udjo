# Laporan Tahap 5 — E-ticket, Email, dan Riwayat

Tanggal: 2026-12-07 · Branch: `feat/lup-booking-platform` · Lingkup: lokal (tanpa perubahan VPS/Nginx/`proxy.ts`)

## Tujuan
Memastikan tiket hanya terbit setelah pembayaran terverifikasi, dapat diunduh sebagai PDF ber-QR oleh
pemilik pesanan, email transaksi memakai tautan yang benar dan tidak membocorkan token QR, serta riwayat
pesanan/kunjungan menampilkan informasi yang cukup untuk pengunjung.

## Hasil audit (yang sudah ada)
- `applyPaymentStatus` adalah **satu-satunya** tempat `ticket.createMany`; tiket diberi kode acak dan
  `qrToken` 256-bit, terikat ke `OrderItem`.
- PDF A5 ber-QR dibuat `lib/ticketing/ticket-pdf.ts`; rute unduh memerlukan otorisasi pesanan dan
  menolak pesanan yang belum `PAID` (`ticketDownloadData`).
- Email dikirim lewat outbox: `RESERVATION`, `PAYMENT`, `TICKETS`, dedupe per `orderId:kind`, klaim
  atomik, batas percobaan, dan worker cron `POST /api/ticketing/emails/dispatch` dengan secret.
- Riwayat tersedia di `/pesanan`, `/tiket-saya`, `/account`, dan alias lama `/account/bookings`,
  `/account/bookings/[id]`, `/account/tickets`.

## Perubahan Tahap 5
1. **Riwayat pesanan lebih lengkap** — `/pesanan` kini menampilkan produk & jumlah, tanggal/sesi
   kunjungan, tanggal pesanan, badge status, serta tautan **Unduh e-ticket PDF** untuk pesanan yang
   tiketnya aktif. Alias lama tetap berfungsi.
2. **Tautan email diperbaiki** — email transaksi sekarang menunjuk ke `/pesanan/<nomor>` dan
   `/tiket-saya` (bukan hanya halaman akun), tanpa menyertakan `LUP1:` maupun `qrToken`. E-ticket PDF
   tetap diunduh dari akun pemilik.
3. **Runner tes diserialkan** — `scripts/test-ticketing.mjs` memakai `--test-concurrency=1`. Semua file
   tes berbagi satu database disposable dan me-reset seluruh tabel; eksekusi paralel sebelumnya dapat
   memicu deadlock PostgreSQL acak saat `beforeEach`.
4. **Tes penguat konfirmasi** untuk signature salah, notifikasi berulang, nominal tidak cocok, dan
   pembacaan status yang tidak boleh menerbitkan tiket.

## Konfirmasi (a) — tes signature salah, notifikasi berulang, nominal tidak cocok
- **Signature salah / dipalsukan** — `tests/ticketing-orders.test.ts`:
  *"valid signature with forged success cannot override provider pending; bad signature never calls
  provider"*. Signature `0…0` ditolak `INVALID_SIGNATURE`, API status tidak dipanggil, **0 tiket**.
- **Notifikasi berulang** — *"concurrent signed webhook replay issues tickets and converts reserved
  quota only once"*. Lima notifikasi sah dikirim bersamaan; hasil: tepat **2 tiket**, satu
  `PAYMENT_SETTLED`, `reserved` → `sold` sekali, dan notifikasi `pending` berikutnya tidak mengubah
  status.
- **Nominal tidak cocok** — *"webhook amount mismatch is rejected before the status API and never
  issues tickets"* (`AMOUNT_MISMATCH`, API status tidak dipanggil, 0 tiket) dan
  *"wrong amount and challenged capture cannot issue tickets"*.

## Konfirmasi (b) — tiket hanya dari pembayaran terverifikasi
- `ticket.createMany` hanya ada di `applyPaymentStatus` (`lib/ticketing/orders.ts:224`).
- `applyPaymentStatus` dipanggil dari:
  1. `processNotification` pada webhook — **setelah** signature SHA-512 diverifikasi **dan** status
     diambil ulang dari API Midtrans (`lib/ticketing/midtrans.ts`).
  2. Route refresh status pengunjung/staf (`POST /api/ticketing/orders/[orderNumber]` dan
     `POST /api/staff/orders`) — memakai status dari `midtransProvider().status`, bukan payload mentah.
- Halaman status (`/pesanan/[orderNumber]`) hanya memanggil `receipt`; `receipt` tidak membuat tiket.
  Tes baru *"reading order status never issues tickets; only verified payment does"* memanggil
  `receipt` tiga kali (0 tiket, tetap `PENDING`), lalu membuktikan tiket baru terbit setelah
  `applyPaymentStatus` dengan status provider terverifikasi.
- Catatan: `applyPaymentStatus` diekspor dan dipakai skrip browser/tes dengan status provider
  simulasi; jalur produksi tetap hanya webhook dan pengecekan API status.

## File
- Diubah: `app/(site)/(ticket-portal)/pesanan/page.tsx`, `lib/ticketing/email-outbox.ts`,
  `tests/ticketing-orders.test.ts`, `scripts/test-ticketing.mjs`,
  `docs/booking/evidence/integration-results.json`, `integration.tap`.
- Baru: laporan ini.

## Hasil verifikasi (lokal)
- Suite disposable (`npm run test:ticketing`): **62 lulus, 0 gagal** (runner serial).
- Kapasitas di PostgreSQL lokal nyata (`npm run test:ticketing-capacity`): **9 lulus**.
- Auth lokal (`npm run test:ticketing-auth`): **17 lulus**.
- `npx tsc --noEmit`: bersih.
- `eslint` pada file tersentuh: bersih.
- `next build` via harness lokal: sukses.

## Batas / pekerjaan tertunda
- **Mirror `Schedule.reserved/sold` harus dihapus sebelum sesi dipublikasikan** (belum dikerjakan).
- Sesi `Schedule` tetap **nonaktif**; tidak ada aktivasi penjualan.
- Transaksi Midtrans sandbox nyata belum dijalankan (Server Key belum ada); email produksi (Resend)
  belum dicoba — lokal memakai Mailpit.
- Kebijakan refund resmi dan skema gelang/offline menunggu keputusan sebelum Tahap 7/Tahap 6.

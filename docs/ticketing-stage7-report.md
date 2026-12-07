# Laporan Tahap 7 — Dashboard, Laporan CSV, Log, dan Pembatalan Mandiri

Tanggal: 2026-12-07 · Branch: `feat/lup-booking-platform` · Lingkup: lokal (tanpa perubahan VPS/Nginx)
· **Refund tidak dibangun** (menunggu kebijakan) · Sesi tetap nonaktif · Mirror `Schedule.reserved/sold`
tetap tertunda dan harus dihapus sebelum publikasi.

## 1. Dashboard
Halaman `/admin/tiket/dashboard` (admin tiket) menampilkan metrik harian berbatas WIB:
- pesanan dibuat hari ini dan pendapatan pesanan yang lunas hari ini;
- check-in hari ini beserta berapa yang masuk lewat sinkron offline;
- tiket aktif dan tiket yang dipakai hari ini;
- pesanan yang perlu review beserta nilainya, dan total pesanan lunas;
- tabel sesi 7 hari ke depan dengan **terisi/kuota/tersedia dari ledger kapasitas**
  (`CapacityUsage`), bukan dari mirror `Schedule.reserved/sold`.

## 2. Laporan CSV
Halaman `/admin/tiket/laporan` menyediakan dua unduhan untuk rentang tanggal WIB:
- `/api/staff/reports/orders` — nomor pesanan, waktu, status, nominal, pelanggan, item, kunjungan,
  jumlah tiket aktif/terpakai, status pembayaran;
- `/api/staff/reports/check-ins` — waktu, nomor pesanan, kode tiket, status, gelang, petugas, sumber.

Berkas memakai pemisah koma dengan kutip ganda yang di-escape, BOM UTF-8 agar terbaca di Excel,
rentang maksimal 5.000 baris, `Cache-Control: private, no-store`, dan hanya untuk admin tiket.

## 3. Log
`/admin/tiket/log` menampilkan 200 peristiwa audit terbaru (waktu WIB, aksi, entitas, aktor,
cuplikan metadata) dengan saringan per aksi. Metadata tidak memuat kredensial, token QR, atau data
pembayaran sensitif. Sumber datanya `AuditLog` yang sudah dipakai alur pembayaran, check-in, dan gelang.

## 4. Pembatalan mandiri (24 jam sebelum kunjungan)
Aturan yang dijalankan `lib/ticketing/cancellation.ts`:
- hanya pesanan **`PAID`**; pesanan `PENDING` tetap berakhir otomatis lewat kedaluwarsa 15 menit;
- batas waktu **24 jam sebelum sesi kunjungan dimulai** (WIB). Sesudah itu `CANCEL_WINDOW_CLOSED`;
- tiket yang sudah `USED` tidak dapat dibatalkan (`TICKET_USED`);
- pembatalan mengubah pesanan menjadi `CANCELLED`, seluruh tiket `ISSUED` menjadi `CANCELLED`,
  menulis email outbox `CANCELLED`, dan mencatat audit `ORDER_SELF_CANCELLED`;
- **uang dan kuota tidak bergerak**: tidak ada refund dan kursi tidak dibuka kembali, karena kebijakan
  refund resmi belum ditentukan. Ini dinyatakan juga di UI dan email.

Endpoint: `POST /api/ticketing/orders/<nomor>/cancel` dengan otorisasi pemilik pesanan (sesi pengunjung
atau cookie akses pesanan), guard same-origin, dan rate limit 10/menit. Tombol "Batalkan pesanan"
muncul di `/pesanan/<nomor>` hanya saat pesanan memenuhi syarat, lengkap dengan tanggal batas.

## Verifikasi (lokal)
- Suite disposable (`npm run test:ticketing`): **74 lulus, 0 gagal** (69 sebelumnya + 5 baru di
  `tests/ticketing-stage7.test.ts`):
  * batas tepat 24 jam dihitung dari sesi kunjungan; pesanan dalam 3 jam ditolak `CANCEL_WINDOW_CLOSED`;
  * tiket `USED` ditolak `TICKET_USED` dan pesanan `PENDING` ditolak `CANCEL_NOT_AVAILABLE`;
  * pembatalan mencabut tiket, mengantrekan email `CANCELLED`, mencatat audit, serta membiarkan
    `CapacityUsage.sold` dan mirror `Schedule.sold` tetap 1;
  * dashboard melaporkan 2 pesanan hari ini, pendapatan Rp150.000, 1 check-in, 2 tiket terbit hari ini,
    1 tiket aktif, dan kuota sesi dari ledger (terisi 1, tersedia 9);
  * CSV meng-escape nama `CV "Uji", Jakarta`, memuat BOM, dan tidak memuat pesanan 60 hari lalu;
  * log menampilkan `PAYMENT_SETTLED` dengan aktor "Sistem" dan saringan aksi bekerja.
- Kapasitas (`npm run test:ticketing-capacity`): **9 lulus**.
- Auth lokal (`npm run test:ticketing-auth`): **17 lulus**.
- `npx tsc --noEmit`: bersih; `eslint` seluruh file tersentuh: bersih.
- `next build` harness lokal: sukses; rute `/admin/tiket/dashboard`, `/admin/tiket/laporan`,
  `/admin/tiket/log`, `/api/staff/reports/[report]`, `/api/ticketing/orders/[orderNumber]/cancel`
  terdaftar.

## Gerbang pra-publikasi Tahap 6
- Uji Playwright panel offline **lulus 4/4** (admin token → manifest → offline queue → sync);
  rincian di `docs/ticketing-checkin-report.md` bagian "Uji browser pra-publikasi".
- Aturan operasional petugas: `docs/ticketing-checkin-operations.md`.
- Form check-in/staf kini memakai `method="post"` sebagai fallback sebelum hidrasi, sehingga kata sandi
  tidak pernah masuk ke URL pada pengiriman form native.

## Batas / pekerjaan tertunda
- **Refund belum ada** dan kuota tidak dibuka saat pembatalan; menunggu keputusan kebijakan.
- Dashboard menghitung saat halaman dimuat (tidak realtime/polling) dan hanya 7 hari ke depan.
- CSV dibatasi 5.000 baris per berkas; rentang lebih besar perlu ekspor bertahap.
- Log menampilkan 200 peristiwa terbaru; belum ada ekspor log atau retensi otomatis.
- **Mirror `Schedule.reserved/sold` masih ada dan harus dihapus sebelum publikasi.**
- Sesi tetap nonaktif; Midtrans sandbox nyata dan email produksi (Resend) belum dijalankan di VPS.
- Uji browser hanya mencakup panel offline gate, belum dashboard/laporan/log.

## File
- Baru: `lib/ticketing/cancellation.ts`, `lib/ticketing/dashboard.ts`, `lib/ticketing/reports.ts`,
  `lib/ticketing/audit.ts`, `app/(site)/admin/tiket/dashboard/page.tsx`,
  `app/(site)/admin/tiket/laporan/page.tsx`, `app/(site)/admin/tiket/log/page.tsx`,
  `app/(site)/api/staff/reports/[report]/route.ts`,
  `app/(site)/api/ticketing/orders/[orderNumber]/cancel/route.ts`,
  `prisma/migrations/20261207130000_email_cancellation_kind/migration.sql`,
  `scripts/test-offline-checkin-browser.mjs`, `docs/ticketing-checkin-operations.md`,
  `tests/ticketing-stage7.test.ts`, laporan ini.
- Diubah: `lib/ticketing/email-outbox.ts` (jenis `CANCELLED`), `lib/ticketing/http.ts` (pesan error),
  `components/ticketing/PortalFlow.tsx` (tombol pembatalan), `components/ticketing/CheckInDesk.tsx`
  (nav admin + `method="post"`), `components/admin/TicketApp.tsx` (nav),
  `app/(site)/(ticket-portal)/pesanan/[orderNumber]/page.tsx`, `scripts/ticketing-local.mjs`
  (aksi `offline-browser`), `scripts/test-ticketing.mjs`, `docs/ticketing-checkin-report.md`.

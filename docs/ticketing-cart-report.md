# Laporan Tahap 3 — Keranjang Server & Penahanan Kuota

Tanggal: 2026-12-07 · Branch: `feat/lup-booking-platform` · Lingkup: lokal (tanpa perubahan VPS/Nginx/`proxy.ts`)

## Tujuan
Memindahkan keranjang dari `localStorage` menjadi keranjang server yang **menahan kuota** sejak item masuk, dengan **ledger kapasitas** sebagai satu-satunya sumber keputusan ketersediaan, sementara `Schedule.reserved/sold` hanya menjadi mirror lama.

## Keputusan desain
- **Sumber kuota = `CapacityUsage`**, termasuk dimensi `SCHEDULE` baru. `reserveOrder` tidak lagi membaca `Schedule.reserved/sold` untuk menerima/menolak; ia memakai `prepareCapacity` + `applyCapacityTx`.
- **Batas sesi** memakai `Schedule.capacity` sebagai limit bawaan dimensi `SCHEDULE` bila admin belum menetapkan `CapacityLimit` eksplisit.
- **Hold keranjang** dilakukan per item (demands disimpan di `CartItem`). Ubah jumlah = rilis hold lama + reservasi baru dalam **satu transaksi** (`adjustCapacity`/`applyCapacityTx`), sehingga seat tidak pernah benar-benar lepas di tengah perubahan.
- **Batas 15 menit tetap** dihitung dari waktu pembuatan keranjang. `GET`/reload **tidak** memperpanjang; hanya keranjang yang benar-benar kedaluwarsa yang di-reset saat item ditambahkan lagi.
- **Kepemilikan** via cookie `lup_cart` (256-bit, HttpOnly) yang di-hash di DB. Keranjang yang sudah terikat ke satu akun menolak akun lain (`CART_FORBIDDEN`).
- **Transfer hold ke pesanan**: saat checkout, isi keranjang diklaim di dalam transaksi pesanan; hold lama dirilis lalu reservasi pesanan diterapkan atomik, lalu baris keranjang dihapus. Snapshot `Order.capacityDay` + `Order.capacityDemands` dipakai untuk rilis/commit saat expire/pembayaran.
- **Baris contoh** (kategori belum resmi) disimpan tetapi **tidak** menahan kuota dan tidak bisa dibayar (`CART_EXAMPLE`).
- **Migrasi aditif**: menambah `Cart`, `CartItem`, kolom kapasitas pada `Order`, dan backfill sekali dari counter `Schedule` ke dimensi `SCHEDULE` agar seat lama tidak hilang.

## File
- Baru: `prisma/migrations/20261207110000_ticketing_cart_holds/migration.sql`, `lib/ticketing/carts.ts`, `app/(site)/api/ticketing/cart/route.ts`, `tests/ticketing-cart.test.ts`, laporan ini.
- Diubah: `prisma/schema.prisma`, `lib/ticketing/capacity.ts`, `lib/ticketing/orders.ts`, `lib/ticketing/portal-data.ts`, `app/(site)/api/ticketing/orders/route.ts`, `components/ticketing/PortalFlow.tsx`, `components/ticketing/PortalChrome.tsx`, `tests/ticketing-orders.test.ts`, `tests/ticketing-capacity.test.ts`, `scripts/test-ticketing.mjs`.

## Perilaku yang diverifikasi
- Tambah item → kuota langsung tertahan (`SCHEDULE` + `PRODUCT`/`TICKET_CLASS`/`BUNDLE`), tanpa order.
- Reload/`GET` tidak mengubah `expiresAt`.
- Ubah jumlah menukar hold secara atomik; hapus item/keranjang kedaluwarsa melepas hold.
- Dua keranjang tidak bisa memegang kursi terakhir; pelepasan satu membuka yang lain.
- Keranjang kedaluwarsa terbaca kosong dan dilepas, baik saat diakses maupun oleh `expireCarts`.
- Keranjang milik akun lain tidak bisa dibaca/dipesan.
- Checkout memindahkan hold ke pesanan, mengosongkan keranjang, dan expiry pesanan melepas hold.
- Kontensi serentak di **semua dimensi** (`TICKET_CLASS`, `PRODUCT`, `VISIT_TYPE`, `INSTITUTION`, `SCHEDULE`) hanya meloloskan satu pemenang.
- Sesi `Schedule` tetap **nonaktif** (tidak ada aktivasi pada tahap ini).

## Hasil verifikasi
- `tests/ticketing-cart.test.ts`: 7 lulus.
- `tests/ticketing-capacity.test.ts`: 9 lulus (termasuk kontensi semua dimensi).
- Suite disposable (`npm run test:ticketing`): **57 lulus, 0 gagal** (auth/keamanan/order/cart/routing).
- Auth lokal: **17 lulus, 0 gagal** (regresi).
- `npx tsc --noEmit`: bersih.
- `eslint` pada file yang disentuh: bersih.
- `next build` (via harness lokal): sukses.

## Catatan / batas
- `Schedule.reserved/sold` masih ditulis sebagai mirror untuk kompatibilitas admin/back-office, tetapi **tidak** dibaca untuk keputusan kuota. Katalog menghitung ketersediaan dari ledger.
- Order lama tanpa `capacityDay` (dibuat sebelum migrasi) tidak dapat melepas ledger saat expire; backfill migrasi menangani hold yang ada saat migrasi. Untuk data produksi lanjutan perlu backfill per-order (di luar tahap ini).
- Refund dan skema gelang/offline tetap menunggu keputusan sebelum tahap terkait.

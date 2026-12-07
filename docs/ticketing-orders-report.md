# Laporan Tahap 4 — Pesanan & Pembayaran Midtrans

Tanggal: 2026-12-07 · Branch: `feat/lup-booking-platform` · Lingkup: lokal (tanpa perubahan VPS/Nginx/`proxy.ts`)

## Tujuan
Memastikan siklus **pesanan → pembayaran Midtrans sandbox → konfirmasi** konsisten dengan
autentikasi pengunjung, keranjang server, dan ledger kapasitas dari Tahap 1–3, lalu menutup
celah operasional tanpa melemahkan jaminan anti-pembayaran-ganda.

## Hasil audit (yang sudah ada)
Alur berikut sudah terimplementasi dan tetap dipertahankan:
- `reserveOrder` membuat pesanan dari keranjang/ledger, mengosongkan cart, menyimpan snapshot
  `capacityDay`/`capacityDemands`, dan menulis mirror `Schedule.reserved`.
- `midtransProvider` membuat transaksi **Snap hosted** hanya ke `app.sandbox.midtrans.com`
  (HTTPS, tanpa kredensial di URL) dan memverifikasi status lewat API status resmi.
- Webhook memverifikasi signature SHA-512 lalu **mengambil ulang status** dari Midtrans;
  `transaction_status` pada payload tidak dipercaya.
- `applyPaymentStatus` idempoten: replay webhook, nominal salah, status lama, dan transaksi
  yang di-challenge tidak menerbitkan tiket; late settlement masuk `PAYMENT_REVIEW`.
- Refund/chargeback mencabut tiket tanpa membuka kembali kuota; expiry cron melepas hold.
- Halaman status memerlukan kepemilikan akun, menampilkan hitung mundur, dan menyediakan
  tombol perbarui status.

## Perubahan Tahap 4
1. **Pemulihan tautan pembayaran yang aman** — `POST /api/ticketing/orders/[orderNumber]/pay`
   (`resumeCheckout`) hanya membuat tautan bila `Payment.checkoutStartedAt` masih `null`,
   artinya percobaan gateway **belum pernah** terjadi. Bila percobaan sudah pernah dimulai
   (termasuk timeout yang hasilnya tidak diketahui), resume **tidak** memanggil gateway lagi,
   sehingga tidak mungkin membuat transaksi ganda. Endpoint memakai `requireSameOrigin`,
   otorisasi kepemilikan pesanan, dan rate limit `pay` 10/menit.
2. **Sinkronisasi status pesanan** — halaman status memanggil refresh sekali otomatis
   (tertunda 1,5 detik) saat masih `PENDING`, dan menyediakan tombol **Buat tautan pembayaran**
   bila tautan belum ada. Bila tautan tetap tidak tersedia, UI menampilkan arahan agar tidak
   membayar ganda dan menghubungi bantuan.
3. **Tes baru** untuk resume aman: dibuat sekali saat belum pernah dicoba, tidak digandakan
   setelah timeout ambigu, dan pesanan kedaluwarsa langsung di-expire tanpa memanggil gateway.

## File
- Baru: `app/(site)/api/ticketing/orders/[orderNumber]/pay/route.ts`, laporan ini.
- Diubah: `lib/ticketing/orders.ts` (`resumeCheckout`), `components/ticketing/PortalFlow.tsx`
  (auto-refresh, tombol resume, catatan anti-bayar-ganda), `tests/ticketing-orders.test.ts`
  (3 tes), `docs/booking/evidence/integration-results.json` & `integration.tap`.

## Batas / keputusan yang dipertahankan
- Bila pembuatan Snap pernah dicoba dan hasilnya ambigu, tautan **tidak** dibuat ulang (by design).
  Pengunjung diarahkan memeriksa status atau menghubungi bantuan; tidak ada pembayaran ganda.
- Transaksi Midtrans sandbox **nyata** belum dijalankan (Server Key belum dikonfigurasi); tes
  memakai provider stub. Webhook asli tetap memerlukan URL HTTPS publik pada tahap rilis.
- `Schedule.reserved/sold` masih ditulis sebagai mirror. **Wajib dihapus/dihentikan sebelum
  sesi dipublikasikan** (pekerjaan tertunda; kandidat Tahap 4 lanjutan atau Tahap 7).
- Kebijakan refund resmi dan skema gelang/offline menunggu keputusan sebelum Tahap 7/Tahap 6.
- Sesi `Schedule` tetap **nonaktif**; tidak ada aktivasi penjualan pada tahap ini.

## Hasil verifikasi (lokal)
- Suite disposable (`npm run test:ticketing`): **60 lulus, 0 gagal** (termasuk 3 tes resume baru).
  Satu run sebelumnya gagal pada tes rate-limit lama karena batas menit bergeser di tengah
  eksekusi; run ulang lulus penuh. Tes itu pra-ada dan tidak menyentuh perubahan ini.
- Kapasitas di PostgreSQL lokal nyata (`npm run test:ticketing-capacity`): **9 lulus**.
- Auth lokal (`npm run test:ticketing-auth`): **17 lulus**.
- `npx tsc --noEmit`: bersih.
- `eslint` pada file tersentuh: bersih.
- `next build` via harness lokal: sukses (rute `/pesanan/[orderNumber]` & API terbangun).

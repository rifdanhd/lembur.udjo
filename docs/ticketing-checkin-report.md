# Laporan Tahap 6 — Gate Check-in, Gelang, dan Mode Offline

Tanggal: 2026-12-07 · Branch: `feat/lup-booking-platform` · Lingkup: lokal (tanpa perubahan VPS/Nginx/`proxy.ts`, tanpa aktivasi sesi)

## Keputusan yang dijalankan
- **Gelang fisik dipakai** — setiap tiket yang lolos gate menerima tepat satu gelang; kode gelang cetak
  boleh diisi petugas, jika kosong server membuatnya. Gelang tercatat di riwayat check-in.
- **Mode offline dibangun** dengan aturan **satu perangkat per pembagian tiket**. Token pembagian
  ditampilkan sekali, mengikat perangkat pertama yang mengunduh, dan tidak dapat dipakai perangkat lain.
- **Mirror `Schedule.reserved/sold` tetap tertunda** dan **sesi tetap nonaktif** (tidak ada penjualan
  yang dibuka pada tahap ini).

## Hasil audit gate yang sudah ada
- `POST /api/staff/check-in` memakai sesi staf, guard same-origin, dan rate limit.
- `checkInTicket` mengunci baris `Order`, menolak tiket ganda lewat `updateMany` bersyarat, dan menolak
  tiket yang tanggal kunjungannya bukan hari ini (WIB).
- Riwayat check-in sudah menampilkan waktu, petugas, sumber, dan nomor reservasi tanpa membocorkan QR.

## Perubahan Tahap 6

### 1. Gelang (schema `Wristband`)
- Satu `Wristband` per `Ticket` (`ticketId` unik) dengan kode kanonik `LUB-` + 16 hex.
- Kode cetak dinormalisasi (huruf besar/kecil sama) dan gagal `WRISTBAND_DUPLICATE` bila bentrok —
  kegagalan membatalkan seluruh transaksi, sehingga tiket tetap `ISSUED` dan tidak ada check-in ganda.
- `GET` gelang di gate bersifat baca-saja: memindai `LUB-…` pada form check-in mengembalikan tiket,
  pesanan, waktu check-in, dan petugas tanpa mengubah status (`wristbandLookup`).
- Riwayat check-in dan panel riwayat kini menampilkan kolom gelang.

### 2. Mode offline (`OfflineAssignment`, `OfflineCheckIn`)
- Admin membuat pembagian per **sesi kunjungan** (`/admin/tiket/offline`), memilih petugas gate.
  Server menyimpan hanya **hash** token; token 64 hex ditampilkan **sekali**.
- Perangkat gate mengunduh manifest (kode + token QR tiket, tiket yang sudah terpakai) untuk dipakai
  tanpa jaringan; check-in disimpan di `localStorage` sebagai antrean ber-`clientEventId`.
- Sinkronisasi mengikat perangkat pada unduhan pertama (`updateMany` bersyarat), menolak perangkat lain
  (`DEVICE_MISMATCH`), hanya mengizinkan petugas yang ditugaskan (atau `ADMIN`), dan menolak token
  yang dicabut/kedaluwarsa (`ASSIGNMENT_INVALID` / `OFFLINE_EXPIRED`).
- Setiap peristiwa diproses dalam satu transaksi bersama check-in dan baris
  `OfflineCheckIn (assignmentId, clientEventId)` unik → replay paralel tetap **satu** check-in.
- Tiket di luar sesi pembagian ditolak (`TICKET_DATE`); jam perangkat tidak dipercaya lebih dari 5 menit
  ke depan; token berlaku sampai pagi setelah hari kunjungan agar gate lewat tengah malam tetap bisa sinkron.
- Pembagian dapat dicabut dari panel admin (perangkat hilang/berganti).

### 3. API dan UI
- `POST /api/staff/check-in` menerima `wristband` opsional dan mengenali pindaian gelang.
- `POST /api/staff/offline` (`manifest` / `sync`, maks. 200 peristiwa) untuk perangkat gate.
- `GET/POST /api/staff/offline/assignments` (admin) untuk daftar, buat, dan cabut pembagian.
- Check-in desk menambahkan input gelang, panel mode offline (unduh token, antrean, sinkron, kembali
  online), dan pemindaian QR otomatis memakai antrean saat offline. Tautan pembagian offline ditambahkan
  di panel pesanan dan nav admin.

## Verifikasi (lokal)
- Suite disposable (`npm run test:ticketing`): **69 lulus, 0 gagal** (62 lama + 7 baru).
  Tes baru `tests/ticketing-checkin.test.ts`:
  * gelang terbit sekali dan pindaian kedua ditolak (`TICKET_USED`, 0 gelang tambahan);
  * gelang cetak tercatat sekali dan pemakaian ulang membatalkan transaksi (tiket tetap `ISSUED`);
  * lookup gelang baca-saja dan kode tak dikenal ditolak `WRISTBAND_INVALID`;
  * pembagian offline mengikat satu perangkat; perangkat kedua ditolak `DEVICE_MISMATCH` tanpa check-in;
  * replay paralel 3× menghasilkan seluruh hasil `APPLIED` dengan **satu** check-in, satu tiket `USED`,
    satu gelang, dan satu audit `TICKET_CHECKED_IN_OFFLINE`;
  * tiket sesi lain ditolak `TICKET_DATE`; pembagian dicabut/kedaluwarsa ditolak;
  * hanya petugas yang ditugaskan yang dapat memakai token (admin boleh memeriksa).
- Kapasitas (`npm run test:ticketing-capacity`): **9 lulus**.
- Auth lokal (`npm run test:ticketing-auth`): **17 lulus**.
- `npx tsc --noEmit`: bersih.
- `eslint` pada seluruh file tersentuh: bersih (state offline memakai `useSyncExternalStore`, bukan
  `setState` di dalam effect).
- `next build` via harness lokal (`node scripts/ticketing-local.mjs build`): sukses; rute baru
  `/admin/tiket/offline`, `/api/staff/offline`, `/api/staff/offline/assignments` terdaftar.

## Batas / pekerjaan tertunda
- **Gelang belum menjadi kredensial masuk atraksi**; tahap ini hanya menerbitkan, menautkan, dan
  memverifikasi gelang di gate. Aturan pemakaian per atraksi menunggu keputusan tahap berikutnya.
- Mode offline berjalan selama **halaman check-in sudah dimuat**; belum ada service worker/PWA instalasi.
  Antrean disimpan per profil browser, sehingga menghapus data situs menghapus antrean yang belum sinkron.
- Gelang yang diisi saat offline baru tervalidasi keunikannya ketika sinkron; gelang bentrok akan
  ditolak dan peristiwanya perlu ditangani petugas.
- **Mirror `Schedule.reserved/sold` masih ada dan harus dihapus sebelum publikasi.**
- Sesi tetap nonaktif; Midtrans sandbox nyata dan email produksi (Resend) belum dijalankan di VPS.

## File
- Baru: `prisma/migrations/20261207120000_checkin_wristband_offline/migration.sql`,
  `lib/ticketing/offline-checkin.ts`, `app/(site)/api/staff/offline/route.ts`,
  `app/(site)/api/staff/offline/assignments/route.ts`, `app/(site)/admin/tiket/offline/page.tsx`,
  `components/ticketing/OfflineAssignments.tsx`, `tests/ticketing-checkin.test.ts`, laporan ini.
- Diubah: `prisma/schema.prisma`, `lib/ticketing/tickets.ts`, `lib/ticketing/check-in-history.ts`,
  `lib/ticketing/http.ts`, `lib/ticketing/admin-access.ts`,
  `app/(site)/api/staff/check-in/route.ts`, `components/ticketing/CheckInDesk.tsx`,
  `components/ticketing/CheckInHistory.tsx`, `components/admin/TicketApp.tsx`,
  `scripts/test-ticketing.mjs`, `scripts/ticketing-db.mjs`,
  `tests/ticketing-orders.test.ts` (pembersihan tabel baru pada reset).
- Artefak lokal `.local/` dan `.next-auth-build/` tidak di-commit; perubahan evidence tes dikembalikan
  ke kondisi sebelumnya.

## Uji browser pra-publikasi (Playwright, 2026-12-07)
`node scripts/ticketing-local.mjs offline-browser` dijalankan pada harness lokal (PostgreSQL 55432,
Next dev 3001, Chromium headless) dan **lulus 4/4**:
- `ADMIN-TOKEN` — panel admin membuat pembagian tanpa perangkat dan menampilkan token 64 karakter sekali;
- `GATE-MANIFEST` — perangkat gate mengunduh 1 tiket dan pembagian terikat ke profil browser itu;
- `GATE-OFFLINE` — jaringan dimatikan (`context.setOffline(true)`), pindaian masuk antrean
  `localStorage` dan **tidak ada** check-in yang mencapai server;
- `GATE-SYNC` — jaringan kembali, tombol sinkron mengirim antrean: tiket `USED`, gelang tercatat,
  satu peristiwa `APPLIED`, tanpa duplikat.

Bukti tangkapan layar di `.local/checkin-offline/` (artefak lokal, tidak di-commit). Temuan sampingan:
klik sebelum hidrasi React pernah mengirim form login sebagai GET sehingga kata sandi masuk ke URL;
form kini memakai `method="post"` sebagai fallback aman sebelum JavaScript aktif.
Aturan operasional petugas: `docs/ticketing-checkin-operations.md`.

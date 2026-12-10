# Audit kesiapan produksi tiket — 10 Desember 2026

**Status: BELUM SIAP PRODUKSI.** Audit ini memakai branch `feat/ticketing-readiness-p0` dari commit lokal `573da53`. Worktree utama memiliki perubahan UI yang belum di-commit dan tidak ikut dalam patch ini. Tidak ada koneksi database bersama, pembayaran nyata, migrasi produksi, atau deployment.

Versi terpasang: Next.js 16.4.6, React 19.2.8, Prisma 6.19.0, Payload CMS 3.90.2. Versi runtime VPS belum dicocokkan. Arsitektur tetap satu aplikasi Next.js/Payload dan PostgreSQL dengan schema `ticketing` terpisah.

## Audit teknis dan keamanan

| Area | Temuan | Prioritas | Status |
| --- | --- | --- | --- |
| Perjalanan pelanggan | Kategori → tiket/tanggal/sesi → cart server → akun → checkout Sandbox → status → PDF/QR → gate terhubung di kode. | P1 | VERIFIED oleh kode/integrasi; browser terbaru belum lulus |
| Kuota | `CapacityUsage` adalah ledger otoritatif. Cart/order hold 15 menit, transfer cart ke order atomik; harga server-side. | P0 | VERIFIED pada PostgreSQL disposable |
| Counter lama | Drift `Schedule.reserved/sold` dapat menggagalkan settlement atau menghalangi kapasitas yang sah. | P0 | FIXED di branch; data aktual BLOCKED |
| Simulasi pembayaran | Sebelumnya menerima sesi CRM tanpa role ticket admin. | P0 | FIXED: sesi admin tiket, flag eksplisit, database uji lokal |
| Tiket Sandbox di gate | Sebelumnya tiket Sandbox PAID dapat di-check-in dan mendapat gelang. Penanda historis dapat kosong. | P0 | FIXED dengan penanda order/tiket dan provider pembayaran; audit data historis BLOCKED |
| Webhook | Signature SHA-512, GET Status provider, nominal, idempotensi, dan late `PAYMENT_REVIEW` ada. Redirect browser bukan sumber kebenaran. | P0 | VERIFIED via stub; delivery HTTPS baru BLOCKED |
| Produksi pembayaran | Endpoint order/webhook masih memanggil `requireSandbox`; `productionConfig` belum menjadi adapter aktif. | P0 | VERIFIED; penjualan nyata tetap tertutup |
| Refund dan recovery | Pembatalan mandiri mencabut tiket tanpa refund otomatis. Workflow paid-late, partial refund, settlement mismatch belum selesai. | P0 sebelum rilis | BLOCKED kebijakan dan implementasi |
| Observabilitas | Dashboard, CSV, audit log, expiry dan email outbox tersedia; alert otomatis belum ada. | P0 sebelum rilis | PROPOSED |

## Integritas database dan inventori

Model sumber kebenaran: `CapacityUsage(day, dimension, refId)` menyimpan reserved dan sold. Snapshot demand pada cart/order mengikat pemilik hold. Settlement mengubah reserved menjadi sold dalam transaksi yang sama dengan penerbitan tiket; tiket PAID tidak bergantung pada timer cart. Settlement terlambat masuk `PAYMENT_REVIEW` tanpa mengambil kursi atau menerbitkan tiket baru.

Perubahan branch ini memperlakukan `Schedule.reserved/sold` sebagai proyeksi diagnostik. Kegagalan cermin menulis audit `SCHEDULE_MIRROR_DRIFT` tanpa membatalkan ledger. Panel admin membaca ledger. Admin dan cart memakai advisory lock sesi yang sama. Migrasi `20261210160000_schedule_mirror_non_authoritative` mengganti constraint cermin lama dengan pemeriksaan nonnegatif tanpa mengubah baris historis.

**Angka database bersama: BLOCKED.** Jalankan query baca saja berikut pada salinan yang disetujui sebelum rilis:

```sql
SELECT s.id, s.date, s.session, s.capacity,
       s.reserved AS legacy_reserved, s.sold AS legacy_sold,
       COALESCE(u.reserved, 0) AS ledger_reserved,
       COALESCE(u.sold, 0) AS ledger_sold
FROM ticketing."Schedule" s
LEFT JOIN ticketing."CapacityUsage" u
  ON u.dimension = 'SCHEDULE' AND u."refId" = s.id
 AND u.day = to_char(s.date, 'YYYY-MM-DD')
WHERE s.reserved <> COALESCE(u.reserved, 0)
   OR s.sold <> COALESCE(u.sold, 0)
   OR COALESCE(u.reserved, 0) + COALESCE(u.sold, 0) > s.capacity;

SELECT o."orderNumber", o.status, o."totalAmount",
       COALESCE(t.tickets, 0) AS tickets,
       COALESCE(p.settled_amount, 0) AS settled_amount
FROM ticketing."Order" o
LEFT JOIN LATERAL (
  SELECT COUNT(*) AS tickets FROM ticketing."Ticket" WHERE "orderId" = o.id
) t ON true
LEFT JOIN LATERAL (
  SELECT SUM(amount) AS settled_amount FROM ticketing."Payment"
  WHERE "orderId" = o.id AND status = 'SETTLED'
) p ON true
WHERE o.status IN ('PAID', 'PAYMENT_REVIEW')
  AND ((o.status = 'PAID' AND COALESCE(t.tickets, 0) = 0)
    OR COALESCE(p.settled_amount, 0) <> o."totalAmount");
```

Query kedua adalah penyaring awal. Jumlah tiket per item, refund, transaksi provider, dan selisih historis wajib ditinjau per order; jangan memperbaiki status/uang otomatis.

## Migrasi, rollback, dan rekonsiliasi

1. Backup dengan koneksi langsung, uji restore ke database kedua, catat hash dan jumlah baris.
2. Jalankan query rekonsiliasi sebelum migrasi pada salinan; klasifikasikan selisih. Tidak ada backfill otomatis dalam patch ini.
3. Terapkan `prisma migrate deploy` pada salinan dan uji ulang checkout, settlement, gate, jumlah baris serta status.
4. Minta persetujuan terpisah sebelum database bersama. Penjualan tetap tertutup selama migrasi.
5. Rollback kode lewat build sebelumnya. Kolom lama tetap ada. Constraint lama hanya boleh dipasang lagi setelah cermin direkonsiliasi; jika data rusak, pulihkan backup yang sudah diuji.

## RBAC dan batas operasional

| Operasi | Pengunjung | CRM | Ticket ADMIN | Gate STAFF |
| --- | --- | --- | --- | --- |
| Pesan/lihat order sendiri | Ya | Tidak | Tidak via sesi pelanggan | Tidak |
| Katalog, kapasitas, laporan | Tidak | Tidak | Ya | Tidak |
| Check-in | Tidak | Tidak | Ya | Ya |
| Simulasi pembayaran | Tidak | Tidak | Hanya lokal disposable + flag | Tidak |
| Refund provider/settlement manual | Belum tersedia | Belum tersedia | Belum tersedia | Belum tersedia |

Simulasi tidak tersedia saat `NODE_ENV=production`, meski Sandbox aktif. CRM tidak memberi izin tiket. Role Finance dan workflow discrepancy perlu desain serta migrasi terpisah.

## Pengujian

- `npm run test:ticketing`: **83/83 PASS** pada PostgreSQL disposable, termasuk 10 pembeli berebut 5 kursi, replay webhook, late settlement, PDF, gate, RBAC, dan migrasi.
- `npx tsc --noEmit`: **PASS**. ESLint file tersentuh: **PASS**. Build produksi lokal Next.js 16.4.6: **PASS**, dengan warning `themeColor` lama di luar cakupan tiket. Build pertama di sandbox tertahan DNS Google Fonts; pengulangan berjaringan berhasil.
- `npm run test:booking-browser`: **FAIL** pada pemeriksaan UI pertama (`page.waitForFunction`, timeout 60 detik). Fixture skrip mengisi `Schedule.sold=1` untuk membuat sesi sold-out, sedangkan kuota aplikasi bersumber dari `CapacityUsage`. Harness browser perlu diperbarui dan dijalankan ulang sebelum gerbang E2E dianggap lulus.
- Transaksi Midtrans nyata pada branch ini, webhook HTTPS target, inbox email, kamera fisik, host publik, dan data produksi: **BLOCKED / belum diverifikasi**. Bukti tes lama tidak dianggap run baru.

## Gerbang rilis dan runbook

| Gerbang | Status | Bukti berikutnya |
| --- | --- | --- |
| P0 RBAC, gate Sandbox, drift cermin | IMPLEMENTED | Review PR dan suite CI |
| Data aktual dan migrasi salinan | BLOCKED | Backup/restore, rekonsiliasi before/after |
| Harga, jadwal, kuota resmi | BLOCKED | Persetujuan operasional; tanpa publikasi otomatis |
| Refund/cancel dan paid-late | BLOCKED | Kebijakan finance dan UAT |
| Midtrans Sandbox HTTPS, email, Google | BLOCKED | Transaksi baru, webhook langsung, inbox dan login |
| Adapter produksi dan secret | BLOCKED | Implementasi terpisah, secret store, UAT |
| Monitoring dan alert | BLOCKED | Webhook 5xx, PAYMENT_REVIEW, drift ledger, email queue, expiry backlog, gate errors |
| Backup, rollback, release | BLOCKED | Eksekusi staging dan persetujuan eksplisit |

Urutan: review PR → backup dan restore salinan → migrasi dan rekonsiliasi salinan → staging Sandbox HTTPS → UAT pelanggan/gate/failure/recovery → monitoring → persetujuan harga/jadwal/refund → backup baru dan rilis terkontrol → smoke test authenticated/webhook/gate → pantau serta rollback jika integritas gagal. Jangan aktifkan kunci produksi, migrasi bersama, atau deploy sebelum approval.

Dokumentasi resmi: [Snap Integration](https://docs.midtrans.com/docs/snap-snap-integration-guide), [Notification Signature dan GET Status](https://docs.midtrans.com/docs/https-notification-webhooks), [Custom Expiry](https://docs.midtrans.com/docs/snap-advanced-feature).

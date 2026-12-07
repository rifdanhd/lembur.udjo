# Aturan operasional check-in offline (petugas gate)

Berlaku untuk gate yang memakai **Pembagian tiket offline** di `/admin/check-in`.

## Sebelum gate dibuka
1. Admin membuat pembagian di `/admin/tiket/offline` untuk sesi kunjungan dan petugas yang bertugas.
   Token ditampilkan **satu kali** — salin saat itu juga, jangan dikirim lewat chat grup.
2. Petugas masuk di **perangkat gate yang sudah ditentukan**, lalu tempel token dan tekan
   **Unduh daftar tiket**. Lakukan saat jaringan masih tersedia.
3. Periksa kartu pembagian: label, tanggal, sesi, dan jumlah tiket di daftar harus sesuai.
   Satu pembagian hanya untuk satu perangkat.

## Selama gate berjalan
4. Pindai QR atau masukkan kode tiket manual. **Isi kode gelang cetak bila memakai stok gelang**;
   bila dikosongkan, server membuatkan kode gelang saat sinkron.
5. Satu tiket = satu gelang. Jangan menempelkan gelang yang sama ke dua tiket — gelang bentrok akan
   ditolak saat sinkron dan tiket kedua tetap dianggap belum check-in.
6. Bila jaringan putus, layar menampilkan **tercatat offline**. Tetap layani pengunjung seperti biasa;
   hitungan "menunggu sinkron" bertambah dan tidak boleh dibiarkan menumpuk tanpa pengawasan.

## Larangan keras
7. **Jangan menghapus data situs / "clear site data", jangan memakai mode incognito, dan jangan berganti
   browser atau perangkat sebelum antrean offline kosong.** Antrean disimpan di profil browser; menghapus
   data situs berarti semua check-in offline yang belum sinkron hilang tanpa jejak di server.
8. Jangan memasukkan token pembagian di perangkat kedua. Perangkat pertama yang mengunduh mengikat
   pembagian itu selamanya; perangkat lain akan ditolak `DEVICE_MISMATCH`.
9. Jangan menutup pembagian dengan menekan "Kembali online" selama masih ada antrean.

## Setelah gate selesai
10. Sambungkan jaringan, tekan **Sinkronkan**. Tunggu sampai pesan "N check-in tersinkron" dan
    hitungan **menunggu sinkron = 0**.
11. Bila ada baris **ditolak**, catat kode tiket dan alasannya, lalu periksa tiket tersebut di panel
    pesanan. Tiket yang sudah dipakai sebelumnya tidak boleh dilayani lagi.
12. Laporkan ke admin bila antrean masih tersisa setelah sinkron atau perangkat hilang/rusak.
    Admin **mencabut** pembagian di `/admin/tiket/offline` agar token tidak dapat dipakai lagi.
13. Riwayat di `/admin/tiket/check-in` adalah acuan akhir; sumber `OFFLINE_DEVICE` menandai check-in
    yang masuk lewat sinkronisasi.

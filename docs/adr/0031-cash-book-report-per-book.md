# Laporan Buku Kas per buku

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0003, ADR 0026, ADR 0029.

## Konteks

PRD §3.9 mendefinisikan laporan Buku Kas sebagai laporan per buku untuk satu rentang tanggal, dengan saldo awal di baris paling atas. Aplikasi sudah memilih satu buku kas pada halaman Transaksi.

## Keputusan

- Laporan **Buku Kas** di menu Laporan menampilkan **satu buku kas per laporan**, dipilih lewat pemilih buku (misalnya Kas RT, Kas DANSOS, Kas 17-an).
- Buku nonaktif tetap bisa dipilih karena riwayat dan saldonya disimpan.
- Pilihan buku disimpan di query string URL (`?buku=`), sehingga layar dan PDF memakai buku yang sama.
- Tombol **Unduh PDF** pada laporan Buku Kas hanya membuat PDF untuk buku yang sedang dipilih.
- Isi laporan mengikuti PRD §3.9: kolom Tanggal, Nama Kegiatan, Pemasukan, Pengeluaran, Saldo, dengan baris saldo awal di paling atas untuk periode terpilih.

## Konsekuensi

- Tidak ada laporan Buku Kas gabungan semua buku dalam satu PDF.
- Saldo awal periode dihitung dari saldo berjalan buku sebelum tanggal mulai periode; saldo akhir adalah saldo pada akhir periode (rinciannya di dokumen rancangan).
- Angka laporan berasal dari baris ledger yang sama dengan halaman Buku Kas dan Transaksi (ADR 0003).

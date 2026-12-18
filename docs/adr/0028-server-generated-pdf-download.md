# Ekspor PDF dibuat di server sebagai file unduhan

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0003, ADR 0026, dan ADR 0027.

## Konteks

Pengguna memilih PDF yang langsung diunduh sebagai file, bukan dialog cetak bawaan browser. Pengguna membuka laporan dari HP maupun desktop, lalu menyimpan atau mengirim PDF ke pihak lain.

## Keputusan

- Setiap laporan di menu Laporan punya aksi **Unduh PDF**.
- File PDF dibuat di **server** oleh aplikasi dari data dan perhitungan yang sama dengan yang tampil di layar (ADR 0003).
- Server mengirim file `.pdf` sebagai unduhan (`Content-Disposition: attachment`); pengguna tidak perlu melewati dialog cetak browser.
- PDF memuat kop surat, periode, nomor halaman, dan baris tanda tangan untuk Ketua RT dan Bendahara.
- Aplikasi menambah satu pustaka pembuat PDF; pilihan pustaka dan tata letaknya dicatat di dokumen rancangan.

## Konsekuensi

- Rute unduhan wajib login dan memakai pemeriksaan peran yang sama dengan halaman Laporan.
- Pembuatan PDF hanya membaca data; tidak menulis ke Google Sheets maupun `AUDIT`.
- Kegagalan membuat PDF harus menghasilkan pesan yang bisa dibaca pengguna, bukan file kosong atau rusak.
- Tidak ada halaman cetak khusus atau tombol cetak browser untuk laporan pada fitur ini.

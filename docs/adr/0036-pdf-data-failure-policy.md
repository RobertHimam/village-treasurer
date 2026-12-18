# PDF ditolak saat data rusak, tetap dibuat dengan catatan untuk peringatan ringan

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0003, ADR 0028, ADR 0032.

## Konteks

Halaman internal sudah membedakan dua jenis masalah data: pembacaan Google Sheets yang gagal atau rantai saldo yang rusak/baris kosong (memblokir penulisan), dan peringatan ringan seperti periode tanpa tarif. Tombol Unduh PDF tidak boleh menghasilkan dokumen dengan angka yang menyesatkan.

## Keputusan

- PDF **tidak dibuat** bila terjadi masalah data berat:
  - Google Sheets gagal dibaca,
  - rantai saldo buku tidak berurutan atau ada baris kosong di ledger yang dipakai laporan Buku Kas/Konsolidasi,
  - data yang sama gagal divalidasi seperti pada halaman sumbernya.
- Saat PDF ditolak, pengguna mendapat pesan yang bisa dibaca dalam bahasa Indonesia; tidak ada file kosong atau rusak yang diunduh.
- Peringatan ringan **tidak menghalangi** PDF:
  - periode tanpa tarif,
  - tidak ada tunggakan,
  - tidak ada transaksi pada periode terpilih.
- Peringatan ringan tampil di layar dan bila relevan dicatat di dalam PDF (misalnya "Ada periode tanpa tarif").
- PDF yang dibuat tetap hanya-baca dan tidak menulis ke Google Sheets maupun `AUDIT`.

## Konsekuensi

- Tombol Unduh PDF dapat mengembalikan halaman/berkas kesalahan yang jelas; UI harus menampilkan pesan tersebut, bukan gagal diam-diam.
- Laporan Buku Kas/Konsolidasi memakai pemeriksaan integritas ledger yang sudah ada (`broken`, `findRowGap`).
- Laporan Tunggakan/Rekap Iuran memakai daftar periode tanpa tarif yang sudah dihitung layanan laporan.
- ADR 0032 tentang peringatan tarif pada laporan Tunggakan mengikuti keputusan ini.

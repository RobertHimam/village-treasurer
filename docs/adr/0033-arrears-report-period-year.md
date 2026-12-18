# Laporan Tunggakan memakai tahun dari tanggal akhir periode

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0029 dan ADR 0032.

## Konteks

Periode Laporan bisa Bulanan, Tahunan, atau Rentang bebas, sedangkan perhitungan Tunggakan di aplikasi berjalan per tahun kalender (halaman Tunggakan memilih satu tahun).

## Keputusan

- Laporan **Tunggakan** memakai **tahun dari tanggal akhir Periode Laporan** sebagai tahun laporan.
- Yang dihitung adalah tunggakan satu tahun kalender penuh untuk tahun tersebut, dengan aturan halaman Tunggakan yang berlaku (hanya periode yang sudah lewat, bulan berjalan belum menunggak, batas `mulai_catat_per_kk`).
- Contoh: periode Bulanan Desember 2026, Tahunan 2026, atau rentang Juli 2025–Juni 2026 semuanya memakai tahun laporan **2026**.
- Judul dan PDF laporan menyebut tahun laporan yang dipakai.

## Konsekuensi

- Mengganti mode periode dalam tahun yang sama tidak mengubah angka Tunggakan; mengganti tahun laporan mengubahnya.
- Perhitungan memakai `getArrears(deps, tahunLaporan)` yang sama dengan halaman Tunggakan.

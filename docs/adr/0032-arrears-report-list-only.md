# Laporan Tunggakan berisi daftar tunggakan

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0011, ADR 0026, ADR 0029.

## Konteks

Halaman Tunggakan punya dua tampilan: daftar KK menunggak dan matriks bayar 12 bulan (ADR 0011). PRD §3.9 menyebut laporan Tunggakan "as per the Tunggakan tab".

## Keputusan

- Laporan **Tunggakan** di menu Laporan menampilkan ringkasan dan **daftar KK menunggak** dengan aturan yang sama seperti halaman Tunggakan: urut periode tertua, memuat jumlah periode belum dibayar dan total rupiah.
- Matriks bayar **tidak** dimasukkan ke laporan maupun PDF; matriks tetap tersedia di menu Tunggakan.
- Angka laporan berasal dari perhitungan tunggakan yang sama (`getArrears`), bukan perhitungan terpisah.
- Hitungan periode yang belum dibayar tetap mengikuti aturan Tunggakan: hanya periode yang sudah lewat, bulan berjalan belum dianggap menunggak, dan batas `mulai_catat_per_kk` berlaku (PRD §3.6, ADR 0017, ADR 0021).

## Konsekuensi

- PDF Tunggakan cukup berupa tabel daftar, bukan tabel 97 KK × 12 bulan.
- Kalau suatu periode belum punya tarif, peringatan yang sama seperti halaman Tunggakan ditampilkan di layar dan dicatat di PDF tanpa menghalangi pembuatan PDF (ADR 0036).

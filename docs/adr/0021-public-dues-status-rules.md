# Aturan status bulanan di Halaman Iuran Warga

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0019 dan 0020; menegaskan kembali PRD §5.4 dan ADR 0017.

## Konteks

Halaman Iuran Warga menampilkan status tiap bulan untuk seluruh KK. Sebagian bulan 2026 sudah punya baris `IURAN` hasil impor, sedangkan `mulai_catat_per_kk` di `PENGATURAN` bernilai `2026-12-01`. Perlu ditetapkan cara memberi label pada bulan sebelum batas pencatatan, bulan berjalan, dan bulan mendatang agar bulan yang belum pernah dicatat per KK tidak disebut "belum lunas".

## Keputusan

Halaman Iuran Warga memakai aturan status yang berlaku (PRD §5.4, ADR 0017). Untuk setiap sel KK × bulan:

- **Lunas** — ada baris `IURAN` untuk KK dan periode itu, termasuk bulan sebelum `mulai_catat_per_kk`; catatan nyata tidak disembunyikan.
- **Belum lunas** — periode wajib yang belum dibayar dan belum punya baris `IURAN`, termasuk bulan berjalan.
- **Tidak tercatat** — bulan sebelum `mulai_catat_per_kk` yang tidak punya baris `IURAN`; bukan utang KK.
- **Belum jatuh tempo** — bulan setelah bulan berjalan.

Periode yang tidak punya tarif berlaku tetap mengikuti aturan matriks yang ada: tidak dilabeli "Belum lunas" (tampil sebagai belum ada tarif).

## Konsekuensi

- Label "Belum lunas" untuk bulan berjalan di halaman publik tidak mengubah perhitungan Tunggakan: daftar tunggakan tetap hanya menghitung periode yang sudah lewat (PRD §3.6).
- Perlakuan KK nonaktif dan KK yang `Tanggal Mulai`-nya di tengah tahun ditetapkan pada ADR berikutnya.
- Rentang bulan/tahun yang ditampilkan dan rincian lain di halaman ditetapkan pada ADR berikutnya.

# Menu Laporan berisi empat laporan

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0003; menyesuaikan navigasi ADR 0018.

## Konteks

Pengguna meminta menu laporan yang bisa diekspor ke PDF. PRD §3.9 dan ADR 0003 sudah menetapkan empat laporan untuk v1, tetapi belum ada menu khusus yang menampungnya.

## Keputusan

- Aplikasi memiliki satu menu **Laporan** yang memuat keempat laporan di PRD §3.9:
  - **Buku Kas** per buku,
  - **Rekap Iuran Bulanan**,
  - **Tunggakan**,
  - **Konsolidasi**.
- Keempat laporan dibuat dalam fitur ini, bukan hanya salah satu atau satu laporan gabungan.

## Konsekuensi

- Menu Laporan menjadi rumah bersama untuk keempat laporan; tampilan, pemilih periode, akses, dan cara ekspor ditetapkan pada ADR berikutnya.
- Excel dan PDF tetap mengikuti ADR 0003 sampai ada keputusan lanjutan tentang format ekspor yang dikerjakan lebih dulu.

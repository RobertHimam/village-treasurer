# Akhir tur onboarding di Ringkasan

**Status:** diterima 19 Desember 2026. Melanjutkan ADR 0040, ADR 0042, ADR 0043.

## Konteks

Tur mengunjungi lima halaman inti dan perlu titik akhir yang jelas serta tidak memaksa pengguna berpindah halaman saat mereka memilih melewati tur.

## Keputusan

- Setelah langkah **Laporan**, langkah **penutup** ditempatkan di **Ringkasan** (`/`): tombol Berikutnya pada langkah Laporan membawa pengguna kembali ke Ringkasan, lalu kartu penutup tampil di tengah layar tanpa sorotan target.
- Menekan **Selesai** pada langkah penutup meninggalkan pengguna di Ringkasan.
- Menekan **Lewati** atau **Esc** di tengah tur **tidak memindahkan halaman**; pengguna tetap di halaman tempat tur ditinggalkan.
- Kartu penutup menjelaskan bahwa tur dapat diputar ulang kapan saja lewat tombol **Panduan**.

## Konsekuensi

- Langkah Laporan memiliki `nextRoute: "/"`; langkah penutup memiliki `prevRoute: "/laporan"` agar tombol Sebelumnya tetap berfungsi.
- Menutup tur di tengah tidak memicu navigasi tambahan; ini mengikuti perilaku bawaan NextStepJS saat `closeNextStep`/lewati dipanggil.
- Tes/browser memeriksa: menyelesaikan tur berakhir di Ringkasan, sedangkan melewati tur di halaman Iuran atau Transaksi tetap berada di halaman tersebut.

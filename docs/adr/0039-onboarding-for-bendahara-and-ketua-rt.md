# Onboarding internal untuk Bendahara dan Ketua RT

**Status:** diterima 19 Desember 2026. Melanjutkan ADR 0016, ADR 0018, ADR 0019, ADR 0030.

## Konteks

Pengguna internal aplikasi adalah Bendahara dan Ketua RT, keduanya masuk lewat `/login` dengan email dan kata sandi Supabase. Setelah login, pengguna langsung dibawa ke halaman Transaksi tanpa penjelasan fungsi menu, istilah, atau alur kerja aplikasi. Halaman publik `/iuran-warga` tidak memerlukan login dan tidak memiliki akun `warga` (ADR 0019, ADR 0025), sehingga berada di luar onboarding ini.

## Keputusan

- Onboarding ditujukan untuk **Bendahara dan Ketua RT**.
- Isi tur **disesuaikan dengan peran**:
  - Bendahara melihat langkah yang menyorot aksi mencatat transaksi dan menerima iuran.
  - Ketua RT melihat penegasan bahwa tampilannya hanya-baca, cara memantau data, dan cara mengunduh laporan; tur tidak menyorot tombol tulis yang tidak ada untuk perannya.
- Halaman publik `/iuran-warga` tidak termasuk cakupan onboarding.

## Konsekuensi

- Langkah tur tidak boleh menargetkan tombol yang hanya dirender untuk Bendahara pada tur Ketua RT; target setiap langkah harus ada untuk peran tersebut.
- `README`/rancangan onboarding menjelaskan dua varian tur per peran dengan urutan yang sama.
- Tidak ada peran atau akun baru.

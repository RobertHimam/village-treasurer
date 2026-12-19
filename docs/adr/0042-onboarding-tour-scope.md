# Cakupan tur onboarding: halaman inti dan ringkasan semua menu

**Status:** diterima 19 Desember 2026. Melanjutkan ADR 0039, ADR 0040.

## Konteks

Aplikasi memiliki sembilan menu internal ditambah tautan publik Iuran Warga. Tur yang mengunjungi semuanya akan panjang dan melelahkan; tur yang hanya diam di satu halaman tidak cukup untuk memahami alur kerja.

## Keputusan

- Tur onboarding mencakup **langkah pembuka dan penutup**, **langkah navigasi** yang memperkenalkan semua grup menu sidebar/drawer, dan kunjungan ke **lima halaman inti**:
  1. **Ringkasan** (`/`) — posisi kas, saldo per buku, tunggakan teratas, transaksi terbaru.
  2. **Transaksi** (`/transaksi`) — daftar transaksi per buku dan aksi pencatatan untuk Bendahara.
  3. **Iuran** (`/iuran`) — penerimaan iuran dan daftar kuitansi.
  4. **Tunggakan** (`/tunggakan`) — daftar tunggakan dan matriks bayar.
  5. **Laporan** (`/laporan`) — empat tab laporan dan tombol Unduh PDF.
- **Transfer, Buku Kas, Tarif, KK, dan Iuran Warga** tidak dibuka satu per satu; semuanya diperkenalkan pada langkah navigasi.
- Perpindahan antarhalaman memakai fitur routing NextStepJS (`nextRoute`/`prevRoute`) dengan urutan langkah yang sama untuk kedua peran; isi dan target langkah menyesuaikan peran sesuai ADR 0039.
- Urutan detail, posisi kartu, dan target tiap langkah ditulis di dokumen rancangan onboarding.

## Konsekuensi

- Setiap halaman yang dikunjungi tur perlu elemen target dengan `id` stabil yang tersedia untuk kedua peran (atau target khusus peran jika hanya ada di satu peran).
- Durasi tur dijaga singkat (sekitar 8 langkah) dengan tombol Lewati di setiap langkah.
- Tidak ada perubahan pada halaman publik `/iuran-warga`.

# Rute dan menu Laporan

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0018, ADR 0026; melengkapi PRD §2.

## Konteks

Menu Laporan adalah halaman internal baru. PRD §2 menyatakan Bendahara dan Ketua RT dapat melihat laporan, dan semua halaman internal memakai shell sidebar (ADR 0018).

## Keputusan

- Sidebar mendapat grup baru **Laporan** setelah grup **Iuran** dan sebelum grup **Data**.
- Grup **Laporan** berisi satu item **Laporan** yang membuka rute **`/laporan`**.
- Menu Laporan terlihat untuk **Bendahara dan Ketua RT**, wajib login, dan hanya-baca untuk keduanya (tidak ada aksi tulis di halaman laporan).
- Rute unduhan PDF berada di bawah `/laporan` dan memakai pemeriksaan login serta peran yang sama.

## Konsekuensi

- Tidak ada perubahan pada grup sidebar lain atau rute publik `/iuran-warga`.
- Guard autentikasi tidak mengecualikan `/laporan`; pengguna tanpa sesi dialihkan ke `/login`.
- Rute `/laporan` dan rute unduhan PDF mengikuti pola halaman internal yang ada (`requireUser`), bukan halaman publik.

# Satu pemilih periode global untuk menu Laporan

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0026; melengkapi PRD §3.9.

## Konteks

PRD §3.9 meminta filter periode bulanan, tahunan, atau rentang bebas untuk laporan. Menu Laporan memuat empat laporan yang perlu dibaca dalam periode yang sama.

## Keputusan

- Menu Laporan memakai **satu pemilih periode global** untuk keempat laporan dengan tiga mode:
  - **Bulanan** — satu bulan dalam satu tahun,
  - **Tahunan** — Januari sampai Desember satu tahun,
  - **Rentang bebas** — tanggal mulai sampai tanggal selesai.
- Periode bawaan adalah **tahun berjalan** (mode Tahunan).
- Pilihan periode disimpan di query string URL, sehingga reload, tautan yang dibagikan, dan perpindahan antar laporan tetap memakai periode yang sama.
- Layar dan PDF memakai periode terpilih yang sama.

## Konsekuensi

- Setiap laporan menafsirkan periode terpilih sesuai isinya; rinciannya dicatat di dokumen rancangan.
- Tanggal yang tidak valid di URL harus ditangani dengan aman (kembali ke periode bawaan atau pesan yang jelas, tanpa error server).
- Saat pengguna mengunduh PDF, periode yang dipakai adalah periode yang sedang tampil di layar.

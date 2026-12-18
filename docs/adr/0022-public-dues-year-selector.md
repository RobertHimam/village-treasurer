# Pemilih tahun di Halaman Iuran Warga

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0019–0021.

## Konteks

Halaman Iuran Warga menampilkan status bulanan per KK. Data `IURAN` saat ini hanya untuk tahun 2026 (891 baris), sedangkan `mulai_catat_per_kk` bernilai `2026-12-01`. Perlu ditetapkan tahun mana yang bisa dilihat pengunjung.

## Keputusan

- Halaman menampilkan **tahun berjalan** secara default (saat ini 2026).
- Pemilih tahun berisi **tahun berjalan ditambah tahun-tahun yang punya baris `IURAN`**, diurutkan dari yang terbaru. Saat ini hanya 2026, sehingga tidak ada tahun kosong yang ditawarkan.
- Tahun berjalan selalu tersedia meskipun belum ada baris `IURAN` pada tahun itu.
- Tahun terpilih dibawa di alamat halaman sebagai `?tahun=YYYY` agar tampilan bisa ditautkan dan dibuka ulang.
- Tahun terpilih menampilkan 12 bulan (Januari–Desember) dengan label status sesuai ADR 0021.

## Konsekuensi

- Tahun yang bukan tahun berjalan dan tidak punya baris `IURAN` tidak muncul di pemilih.
- Saat tahun berganti, tahun baru otomatis menjadi pilihan default dan tahun lama tetap bisa dipilih selama punya baris `IURAN`.

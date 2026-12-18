# Halaman Iuran Warga hanya menampilkan status bulanan

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0019–0022.

## Konteks

Halaman Iuran Warga terbuka untuk publik dan menampilkan seluruh KK. Perlu ditetapkan apakah nominal iuran, total pembayaran, tanggal bayar, atau nomor kuitansi ikut ditampilkan.

## Keputusan

- Halaman publik hanya menampilkan **nomor rumah, nama kepala keluarga, dan status tiap bulan** (Lunas / Belum lunas / Tidak tercatat / Belum jatuh tempo) beserta legenda status.
- Halaman publik **tidak** menampilkan nominal iuran, total pembayaran per KK, tanggal bayar, nomor kuitansi, atau data kas/buku.
- Tidak ada tautan dari halaman publik ke rincian pembayaran atau halaman internal aplikasi.

## Konsekuensi

- Warga yang membutuhkan bukti nominal, tanggal, atau nomor kuitansi meminta rincian itu kepada Bendahara; kuitansi tetap tersedia di halaman Iuran internal.
- Penambahan rincian pembayaran ke halaman publik di kemudian hari memerlukan keputusan dan ADR baru.

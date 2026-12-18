# KK nonaktif dan KK yang bergabung di tengah tahun di Halaman Iuran Warga

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0019–0023; sejalan dengan PRD §3.4 dan ADR 0011.

## Konteks

Halaman Iuran Warga menampilkan seluruh KK. Perlu ditetapkan perlakuan untuk KK yang berstatus nonaktif dan KK aktif yang `Tanggal Mulai`-nya jatuh di tengah tahun.

## Keputusan

- Halaman publik hanya menampilkan **KK aktif** (`Aktif = TRUE`). KK nonaktif tidak tampil di halaman publik.
- Untuk KK aktif yang punya `Tanggal Mulai`, bulan **sebelum bulan bergabung** tampil **Belum jatuh tempo** (bukan utang), kecuali bulan itu sudah punya baris `IURAN` maka tetap tampil **Lunas**.
- Bila `Tanggal Mulai` kosong, tidak ada batasan bulan bergabung.

## Konsekuensi

- KK nonaktif tetap terlihat oleh pengurus di halaman internal KK, tetapi barisnya hilang dari halaman publik.
- Aturan ini sama dengan matriks Tunggakan yang ada: periode sebelum bergabung berstatus `not_due` dan tidak dihitung sebagai tunggakan.
- Saat ini ke-97 KK berstatus aktif dan `Tanggal Mulai` kosong, sehingga belum ada baris yang terpengaruh.

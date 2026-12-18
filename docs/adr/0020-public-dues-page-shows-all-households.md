# Halaman Iuran Warga menampilkan seluruh KK

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0019.

## Konteks

Halaman Iuran Warga terbuka untuk publik tanpa login. Pilihan isi halaman: daftar seluruh KK, pencarian per nomor rumah, atau ringkasan agregat.

## Keputusan

- Halaman Iuran Warga menampilkan **daftar seluruh KK**: nomor rumah, nama kepala keluarga, dan status iuran tiap bulan.
- Daftar tidak dibatasi pada hasil pencarian; siapa pun yang membuka halaman dapat melihat seluruh baris KK.
- Konsekuensi privasi disadari: nama kepala keluarga, nomor rumah, dan status pembayaran iuran menjadi informasi publik.

## Konsekuensi

- Tidak ada data kas, saldo buku, atau data internal lain di halaman ini.
- Format status per bulan dan periode yang ditampilkan ditetapkan pada ADR berikutnya.

# Halaman iuran publik tanpa akun warga

**Status:** diterima 18 Desember 2026. Mengubah batas lingkup PRD §2 dan §7; melengkapi ADR 0002.

## Konteks

Pengguna meminta menu untuk melihat iuran warga (lunas dan belum lunas) yang dapat dilihat oleh Bendahara, Ketua RT, dan warga. ADR 0002 hanya mengenal dua peran pengurus, sedangkan PRD §7 menunda portal transparansi dan login warga.

## Keputusan

- Tidak ada peran atau akun `warga` baru; Supabase tetap hanya menyimpan akun pengurus (`bendahara` dan `ketua_rt`).
- Halaman **Iuran Warga** bersifat publik: dapat dibuka tanpa login oleh siapa pun yang memiliki tautannya, termasuk Bendahara dan Ketua RT.
- Halaman ini hanya-baca: tidak ada aksi tulis dan tidak menampilkan data kas atau data internal lain.

## Konsekuensi

- Guard autentikasi harus mengizinkan akses anonim khusus ke rute halaman publik ini; semua halaman lain tetap memerlukan login dan peran yang ada.
- Isi rinci halaman (data KK yang ditampilkan, periode, dan format status) ditetapkan pada ADR berikutnya.
- PRD §2 dan §7 diperbarui saat rancangan final disetujui.

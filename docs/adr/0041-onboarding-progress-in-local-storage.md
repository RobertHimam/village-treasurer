# Status onboarding disimpan di browser per akun

**Status:** diterima 19 Desember 2026. Melanjutkan ADR 0040.

## Konteks

Onboarding hanya perlu muncul otomatis sekali untuk tiap pengguna di tiap browser. Aplikasi hanya punya dua akun internal dan Supabase sengaja dibatasi untuk autentikasi dan peran (ADR 0014); menambah kolom status onboarding akan membutuhkan migrasi database dan perubahan izin.

## Keputusan

- Status "sudah melihat onboarding" disimpan di **`localStorage` browser**, dengan kunci yang memuat **versi tur dan identitas akun** (ID pengguna; untuk mode demo memakai identitas peran demo). Email tidak disimpan di kunci.
- Menekan **Selesai**, **Lewati**, atau tombol **Esc** sama-sama menandai onboarding sudah dilihat sehingga tur tidak muncul otomatis lagi di browser itu.
- Tombol **Panduan** tetap dapat memutar ulang tur kapan saja tanpa menghapus status.
- Tidak ada perubahan skema atau izin Supabase untuk fitur ini.
- Jika `localStorage` tidak tersedia (misalnya diblokir browser), halaman tetap berjalan normal dan tur tidak boleh membuat aplikasi error; tur mulai otomatis tanpa status tersimpan.

## Konsekuensi

- Status mengikuti browser dan akun, bukan lintas perangkat: pengguna yang login di perangkat lain akan melihat tur sekali di perangkat itu.
- Jika isi tur diubah di kemudian hari dan ingin ditampilkan ulang, naikkan versi tur di kunci penyimpanan.
- Tes unit memakai `localStorage` palsu untuk memeriksa: pengguna baru memulai otomatis, setelah Selesai/Lewati tidak mulai lagi, tombol Panduan tetap memulai, dan akun lain di browser yang sama tetap mendapat tur sendiri.

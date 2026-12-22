# Langkah onboarding responsif untuk desktop dan HP

**Status:** diterima 19 Desember 2026. Melanjutkan ADR 0018, ADR 0042, ADR 0043.

> **Catatan implementasi 22 Desember 2026:** target langkah tidak berubah. Bila target menjadi tersembunyi karena jendela diubah ukurannya di tengah tur, kartu digeser agar tetap di dalam viewport tanpa memulai ulang tur; perubahan breakpoint di tengah tur tidak mengganti varian langkah (teks kartu bisa basi sampai tur dimulai ulang). Lihat `docs/onboarding-nextstep.md` dan backlog P3.

## Konteks

App shell (ADR 0018) hanya merender sidebar pada lebar 1024px ke atas. Di bawah 1024px navigasi berada di drawer Radix Dialog yang isinya baru terpasang saat dibuka, sehingga NextStepJS tidak dapat menyorot item menu di dalam drawer yang tertutup.

## Keputusan

- Tur memiliki **langkah responsif** yang dipilih saat tur dimulai berdasarkan media query `(min-width: 1024px)`:
  - **Desktop (≥1024px):** langkah navigasi menyorot sidebar dan grup menunya. Halaman inti disorot pada elemen kontennya.
  - **HP/tablet (<1024px):** langkah navigasi menyorot tombol menu di bilah atas dan menjelaskan bahwa tombol itu membuka semua halaman. Halaman inti tetap dikunjungi lewat perpindahan halaman otomatis dan disorot pada elemen kontennya.
- **Drawer tidak dibuka otomatis** oleh tur; tidak ada langkah yang menargetkan elemen di dalam drawer tertutup.
- Urutan langkah, informasi, dan label kontrol sama untuk kedua ukuran; hanya selector dan kalimat penunjuk navigasi yang menyesuaikan.
- Setiap langkah harus memiliki target yang ada untuk peran yang sedang bertur dan untuk ukuran layar tersebut. Jika suatu aksi hanya ada untuk Bendahara, tur Ketua RT menyorot elemen yang ada untuk kedua peran (misalnya judul bagian atau daftar), bukan tombol yang tidak dirender.
- Kartu tur tetap dalam batas viewport 360px dan tidak menyebabkan scroll horizontal.

## Konsekuensi

- Komponen tur membaca media query di sisi klien sebelum memulai tur; perubahan ukuran jendela saat tur berjalan tidak diwajibkan mengganti langkah di tengah jalan (mulai ulang tur akan memakai varian yang sesuai).
- Elemen target perlu `id` stabil yang tidak dipakai untuk hal lain, dan diuji pada 1440px serta 360px untuk kedua peran.
- Tidak ada perubahan pada perilaku drawer mobile atau navigasi desktop yang sudah ada.

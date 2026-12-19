# Kartu tur onboarding memakai sistem visual aplikasi

**Status:** diterima 19 Desember 2026. Melanjutkan ADR 0016, ADR 0018, ADR 0042.

## Konteks

Kartu bawaan NextStepJS memiliki tampilan dan teks kontrol berbahasa Inggris yang berbeda dari aplikasi. ADR 0016 mengunci sistem visual Minimalism & Swiss Style dengan palet navy/biru/emas, light mode, radius 0.25rem, tanpa gradient, glass, atau emoji.

## Keputusan

- Tur memakai **kartu kustom** (`cardComponent` NextStepJS) yang dibangun dari komponen `Card` dan `Button` aplikasi serta ikon Lucide; **tanpa emoji**.
- Warna, tipografi, radius, dan fokus mengikuti ADR 0016; kartu memakai latar putih, teks gelap, aksen navy/biru/emas, dan bayangan halus tanpa gradient atau efek kaca.
- Seluruh teks kontrol berbahasa Indonesia: **Lewati**, **Sebelumnya**, **Berikutnya**, **Selesai**, dan indikator **Langkah X dari Y**.
- Overlay di belakang sorotan memakai warna navy gelap dengan opacity rendah agar target tetap terlihat; target disorot dengan padding dan radius kecil.
- Kartu responsif hingga lebar 360px (lebar maksimum dibatasi lebar viewport dikurangi margin), tombol minimal 44px, fokus keyboard terlihat, dan mendukung navigasi keyboard NextStepJS (panah kiri/kanan, Esc untuk melewati).
- Langkah yang menyorot area aksi tidak boleh diklik selama tur (interaksi pada target dinonaktifkan untuk langkah tersebut).

## Konsekuensi

- Perlu komponen klien kartu tur kustom dan kelas Tailwind yang konsisten dengan token aplikasi; tidak ada stylesheet eksternal atau font baru.
- Tes kontrak UI memeriksa label Indonesia, tidak ada emoji, tombol minimal 44px, dan pemakaian komponen aplikasi.
- Karena IBM Plex belum dimuat (catatan ADR 0016), kartu memakai font stack aplikasi yang sama dengan halaman lain.

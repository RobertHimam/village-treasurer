# Tombol "Panduan" di footer sidebar dan drawer

**Status:** diterima 19 Desember 2026. Melanjutkan ADR 0018, ADR 0040, ADR 0044.

> **Catatan implementasi 22 Desember 2026:** saat tur ditutup, fokus kembali ke tombol pemicu yang masih terlihat; bila pemicu tidak diingat (misalnya tur mulai otomatis) atau tersembunyi setelah resize, fokus jatuh ke tombol **Panduan** yang terlihat di desktop atau tombol menu `#tour-menu-button` di HP.

## Konteks

Tombol untuk memutar ulang onboarding perlu mudah ditemukan dari halaman mana pun tanpa menambah item menu baru atau mengubah header halaman yang dipakai untuk aksi utama.

## Keputusan

- Tombol **"Panduan"** ditempatkan di footer shell yang sama untuk desktop dan HP: di bagian bawah sidebar (≥1024px) dan di dalam drawer mobile (<1024px), berdekatan dengan email, lencana peran, dan tombol **Keluar**.
- Tombol tersedia untuk **Bendahara dan Ketua RT** di semua halaman internal, termasuk saat mode demo.
- Tombol memanggil tur peran yang sedang aktif (varian desktop atau HP sesuai ADR 0044), berikon Lucide dengan teks "Panduan", target sentuh minimal 44px, dan tidak mengubah status "sudah melihat" di localStorage.
- Menekan "Panduan" saat tur sedang berjalan tidak membuka tur kedua; perilaku tombol aman bila tur sudah aktif.

## Konsekuensi

- `SidebarFooter` mendapat satu tombol klien tambahan; karena dipakai bersama oleh sidebar dan drawer, tidak ada duplikasi logika.
- Tombol tidak menulis ke Google Sheets, tidak memanggil server action, dan tidak mengubah data.
- Tes UI memastikan tombol hadir untuk kedua peran di sidebar dan drawer serta memanggil `startNextStep` dengan nama tur yang sesuai.

# Pemicu onboarding: otomatis sekali setelah login dan bisa diputar ulang

**Status:** diterima 19 Desember 2026. Melanjutkan ADR 0039.

## Konteks

Pengguna internal perlu mengenal aplikasi segera setelah masuk, tetapi tur yang muncul terus-menerus akan mengganggu pekerjaan sehari-hari.

## Keputusan

- Onboarding **mulai otomatis satu kali** setelah pengguna berhasil login, selama ia belum pernah menyelesaikan atau melewati tur di browser tersebut.
- Tersedia tombol **"Panduan"** untuk memutar ulang tur kapan saja, untuk kedua peran.
- Tur dimulai di halaman tempat pengguna mendarat setelah login (saat ini `/transaksi`); alur redirect login tidak diubah.
- Aturan kapan tur dianggap selesai dan tempat penyimpanan status ditetapkan pada ADR berikutnya.

## Konsekuensi

- Aplikasi perlu komponen klien yang memeriksa status onboarding setelah halaman internal dimuat, lalu memanggil `startNextStep` milik NextStepJS.
- Tombol "Panduan" memanggil tur yang sama tanpa menghapus atau mengubah data apa pun.
- Tidak ada perubahan pada alur login/logout dan halaman publik `/iuran-warga`.

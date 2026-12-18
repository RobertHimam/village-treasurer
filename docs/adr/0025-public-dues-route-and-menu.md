# Rute dan menu Halaman Iuran Warga

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0019–0024; menyesuaikan navigasi ADR 0018 dan guard autentikasi.

## Konteks

Halaman Iuran Warga publik tanpa login. Pengurus (Bendahara, Ketua RT) tetap bekerja di aplikasi bershell sidebar, sedangkan warga tidak punya akun. Perlu ditetapkan alamat halaman dan letak menunya.

## Keputusan

- Rute publik: **`/iuran-warga`**, dapat dibuka tanpa login dan tidak memerlukan sesi Supabase.
- Halaman publik berdiri sendiri dengan header publik sederhana (identitas RT, judul halaman, pemilih tahun), tanpa sidebar admin. Semua pengunjung, termasuk pengurus yang login, melihat tampilan publik yang sama.
- Menu sidebar **Iuran Warga** ditambahkan pada grup **Iuran** untuk pengguna yang login (Bendahara dan Ketua RT), dan membuka `/iuran-warga` di tab baru agar aplikasi pengurus tetap terbuka.
- Guard autentikasi mengizinkan akses anonim khusus ke `/iuran-warga`; semua rute lain tetap memerlukan login.
- Halaman publik mengirim penanda `noindex` agar tidak diindeks mesin pencari, karena aksesnya berbasis tautan (ADR 0019).

## Konsekuensi

- `/iuran-warga` tidak memakai shell admin (ADR 0018), tidak menampilkan email/peran pengguna, tombol aksi, atau data internal.
- Item menu sidebar tidak perlu status aktif karena selalu membuka tab baru.
- PRD §2 dan §7 diperbarui setelah rancangan final disetujui.

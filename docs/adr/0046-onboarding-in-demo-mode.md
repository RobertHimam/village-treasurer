# Onboarding di mode demo mengikuti perilaku produksi

**Status:** diterima 19 Desember 2026. Melanjutkan ADR 0041, ADR 0044, ADR 0045.

## Konteks

Mode demo lokal (`LOCAL_DEMO=true`) tidak memakai Supabase: pengguna langsung masuk dengan peran dari cookie dan dapat berganti peran lewat banner demo. Mode demo dipakai untuk mencoba aplikasi dan memeriksa kedua peran.

## Keputusan

- Onboarding di mode demo berperilaku **sama seperti produksi**: mulai otomatis sekali per peran demo di browser tersebut, dengan kunci `localStorage` yang memakai identitas peran demo (terpisah dari akun Supabase).
- **Berganti peran di banner demo** dianggap sebagai pengguna demo lain, sehingga tur peran baru akan mulai otomatis satu kali bila belum pernah dilihat.
- Tombol **Panduan** tetap tersedia di footer sidebar/drawer dan dapat memutar ulang tur peran yang sedang aktif.
- Banner demo tetap tampil di bagian paling atas; overlay dan kartu tur tidak boleh menutupinya secara permanen atau mengubah cara kerja tombol ganti peran di luar tur.

## Konsekuensi

- Tidak ada pengecualian kode khusus demo untuk onboarding selain pemilihan identitas akun pada kunci `localStorage`.
- Verifikasi lokal di mode demo harus mencoba kedua peran dan memastikan masing-masing mendapat tur sendiri.
- Tidak ada perubahan pada mekanisme cookie atau banner demo yang ada.

# Blok tanda tangan PDF hanya berisi jabatan

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0003 dan ADR 0028.

## Konteks

PRD §3.9 meminta PDF memuat kop surat dan baris tanda tangan untuk Ketua RT dan Bendahara. Tab `PENGATURAN` saat ini belum menyimpan nama pengurus, dan pengguna memilih blok tanda tangan sederhana.

## Keputusan

- Kop surat PDF memuat identitas RT sesuai PRD §3.9: **RT 31 / RW 06, Perum Surya Residence, Damarsi Buduran Sidoarjo**.
- Blok tanda tangan memuat dua kolom, **Ketua RT** dan **Bendahara**, masing-masing dengan ruang kosong untuk tanda tangan.
- Tidak ada nama penanda tangan, tempat, atau tanggal cetak otomatis di blok tanda tangan.
- Tidak ada kunci baru di tab `PENGATURAN` untuk nama pengurus pada fitur ini.

## Konsekuensi

- Nama penanda tangan ditulis tangan setelah PDF dicetak.
- Tata letak kop dan blok tanda tangan cukup memakai teks statis; tidak ada data pengurus baru yang perlu diisi.

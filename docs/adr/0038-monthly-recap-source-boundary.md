# Rekap Iuran Bulanan memilih sumber berdasarkan batas `mulai_catat_per_kk`

**Status:** diterima 18 Desember 2026. Mengubah PRD §5.4; melanjutkan ADR 0003, ADR 0017, ADR 0026, ADR 0029.

> **Klarifikasi 22 Desember 2026 (ADR 0049):** kartu **Rekap {Bulan Tahun}** di halaman Iuran adalah ringkasan bulan berjalan WIB dari kuitansi, bukan **Rekap Iuran Bulanan** di menu Laporan. Aturan batas `mulai_catat_per_kk` di ADR ini tetap berlaku untuk laporan dan tidak berubah.

## Konteks

PRD §5.4 menyebut rekap iuran bulanan memakai `REKAP_LEGACY` untuk Jan–Jun 2026 dan `IURAN` untuk bulan-bulan setelahnya. Di spreadsheet nyata, `REKAP_LEGACY` berisi Jan–Nov 2026 dengan angka yang berbeda dari `IURAN`, sedangkan `IURAN` berisi baris Jan–Des 2026. Tab `PENGATURAN` mencatat `mulai_catat_per_kk = 2026-12-01`.

## Keputusan

- Sumber tiap bulan di **Rekap Iuran Bulanan** ditentukan oleh **batas `mulai_catat_per_kk`**:
  - bulan **sebelum** bulan batas → dari tab `REKAP_LEGACY`,
  - bulan **sejak** bulan batas → dari baris `IURAN`.
- Untuk data saat ini (`mulai_catat_per_kk = 2026-12-01`): Januari–November 2026 memakai `REKAP_LEGACY`, Desember 2026 memakai `IURAN`.
- Setiap baris bulan di layar dan PDF diberi label sumbernya.
- Isi kolom mengikuti PRD §3.9: jumlah KK bayar, target (KK aktif × tarif), terkumpul, selisih, serta pecahan Kas RT, DANSOS, 17-an.
- PRD §5.4 diperbarui agar memakai batas `mulai_catat_per_kk`, bukan Jan–Jun yang tetap.

## Konsekuensi

- Batas tidak di-hardcode ke Juni atau Desember; perubahan `mulai_catat_per_kk` mengubah sumber bulan secara otomatis.
- Bulan sebelum batas yang tidak punya baris di `REKAP_LEGACY` ditampilkan tanpa angka dan diberi catatan, bukan dianggap Rp 0.
- `REKAP_LEGACY` hanya dipakai untuk laporan; tetap tidak membuat baris `IURAN` dan tidak memengaruhi Tunggakan (PRD §5.2).
- Layanan perlu membaca tab `REKAP_LEGACY` (repositori baca baru) dengan cache dan invalidasi yang sama seperti tab lain.

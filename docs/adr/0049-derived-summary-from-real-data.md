# Ringkasan dan Rekap Iuran dihitung dari data nyata

**Status:** diterima 22 Desember 2026. Melanjutkan ADR 0008, ADR 0038, dan ADR 0048.

## Konteks

Desain baru menampilkan Ringkasan yang lebih padat dan kartu **Rekap {Bulan Tahun}** di halaman Iuran. Semua angka harus berasal dari data nyata dan logika yang sudah ada, bukan angka contoh desain, dan harus jujur saat data kosong, tarif belum ada, atau pembacaan gagal.

## Keputusan

- **Ringkasan (`/`) dihitung dari layanan baca yang ada:**
  - empat KPI: **Total saldo** (jumlah saldo buku), **Iuran bulan ini** (total kuitansi bertanggal bulan berjalan WIB), **Tunggakan {tahun}** (total tunggakan dari `getArrears`), dan **KK aktif**;
  - **Saldo per buku** dengan bar tersegmentasi porsi saldo tiap buku;
  - **Tunggakan teratas**: lima KK dengan tunggakan terbesar dari `getArrears` (daftar lengkap tetap di `/tunggakan`);
  - **Transaksi terbaru**: lima baris transaksi terakhir lintas buku.
  - Di mobile, total saldo tampil sebagai kartu hero navy dengan legenda saldo per buku memakai `formatRupiahCompact`.
- **Kartu Rekap {Bulan Tahun} di halaman Iuran** dihitung oleh fungsi domain murni `buildMonthlyRecap` (`lib/domain/recap.ts`):
  - target = tarif periode berjalan (`rateForPeriod`) × jumlah KK aktif;
  - terkumpul = total kuitansi bertanggal bulan berjalan WIB;
  - N dari M = jumlah KK aktif unik yang punya kuitansi di bulan itu;
  - persen = terkumpul / target dengan satu angka desimal koma (`formatPercentID`); bar progres dibatasi 0–100;
  - selisih = terkumpul − target; pecahan per buku: Kas RT, DANSOS, Kas 17-an.
- **Keadaan jujur:** bila tarif bulan berjalan tidak ada, kartu menampilkan "Belum ada tarif untuk {Bulan Tahun}" dan tidak menghitung target/selisih (bukan nol palsu). Bila data gagal dibaca, halaman menampilkan pesan kesalahan dan tidak menampilkan angka palsu; bagian kosong memakai keadaan kosong yang sudah ada.
- **Helper baru:** `formatDateLongID` dan `formatDateMonthLongID` (memvalidasi tanggal ISO), `formatRupiahCompact` (satuan `jt` dan `M`), `formatPercentID`.
- **Bukan objek yang sama dengan laporan:** kartu Rekap di halaman Iuran hanya merangkum bulan berjalan dari kuitansi, bukan **Rekap Iuran Bulanan** di menu Laporan (ADR 0026, 0038) yang memilih sumber per bulan berdasarkan batas `mulai_catat_per_kk`.

## Konsekuensi

- Tidak ada skema, tab, kolom, atau data baru; tidak ada perhitungan tunggakan baru (tetap `getArrears`).
- Tidak ada angka contoh desain yang ditampilkan ke pengguna.
- Tes unit mencakup helper baru, Rekap Iuran, dan kontrak halaman; angka Ringkasan/Rekap mengikuti data layanan baca.

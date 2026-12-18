# Empat tab laporan di halaman /laporan

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0026, ADR 0029, ADR 0030.

## Konteks

Menu Laporan memuat empat laporan dengan satu pemilih periode global. Pengguna perlu berpindah laporan tanpa kehilangan periode yang sudah dipilih.

## Keputusan

- Halaman **`/laporan`** menampilkan empat tab dalam satu halaman:
  1. **Buku Kas** (tab bawaan),
  2. **Rekap Iuran Bulanan**,
  3. **Tunggakan**,
  4. **Konsolidasi**.
- Tab aktif disimpan di query string URL, sehingga reload dan tautan yang dibagikan membuka tab yang sama.
- Pemilih Periode Laporan dan pemilih buku berada di halaman yang sama; berpindah tab tidak mereset periode atau buku yang sudah dipilih.
- Tombol **Unduh PDF** berada di tab yang sedang aktif dan mengekspor laporan yang sedang tampil.

## Konsekuensi

- Sidebar tetap punya satu item **Laporan** di grup **Laporan** (ADR 0030), bukan empat item.
- Semua parameter tampilan (tab, periode, buku) ada di URL; tidak ada state tab yang tersembunyi di penyimpanan browser.
- Layar mengikuti pola tab yang sudah ada (`Segmented`/tautan) dan tetap responsif mulai 360px sesuai ADR 0018.

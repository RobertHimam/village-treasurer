# Konsolidasi dihitung per akhir Periode Laporan

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0003, ADR 0026, ADR 0029.

## Konteks

PRD §3.9 mendefinisikan laporan Konsolidasi sebagai saldo akhir tiap buku kas ditambah totalnya, untuk satu titik waktu. Menu Laporan sudah punya Periode Laporan global.

## Keputusan

- Laporan **Konsolidasi** menampilkan saldo akhir setiap buku kas dan total **Saldo Konsolidasi** per **tanggal akhir Periode Laporan** yang dipilih.
- Titik waktu mengikuti periode: Tahunan 2026 berarti per 31 Desember 2026, Bulanan berarti per akhir bulan terpilih, Rentang bebas berarti per tanggal selesai.
- Saldo tiap buku dihitung dari baris ledger sampai dengan tanggal tersebut, bukan selalu saldo terkini.
- PDF memuat titik waktu yang sama dengan layar.

## Konsekuensi

- Tanggal acuan ditampilkan jelas di layar dan di PDF agar tidak tertukar dengan posisi hari ini.
- Bila tidak ada baris ledger sampai tanggal acuan, saldo buku ditampilkan Rp 0.
- Total adalah penjumlahan saldo seluruh buku pada tanggal acuan; angka per buku konsisten dengan laporan Buku Kas untuk periode yang sama.

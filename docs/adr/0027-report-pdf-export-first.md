# Ekspor PDF lebih dulu, Excel menyusul

**Status:** diterima 18 Desember 2026. Melanjutkan ADR 0003 dan ADR 0026.

## Konteks

PRD §3.9 dan ADR 0003 menetapkan setiap laporan bisa diekspor ke Excel (`.xlsx`) dan PDF. Pengguna meminta menu laporan yang bisa diekspor ke PDF.

## Keputusan

- Fitur ini mengerjakan **ekspor PDF** untuk keempat laporan di ADR 0026.
- Ekspor **Excel (`.xlsx`) ditunda** ke tahap berikutnya; ADR 0003 tetap berlaku sebagai arah jangka panjang.
- Layar dan PDF memakai data dan perhitungan yang sama; calon ekspor Excel nanti juga harus memakai sumber yang sama (ADR 0003).

## Konsekuensi

- Tidak ada pustaka atau tombol Excel pada fitur ini.
- PRD §3.9 tetap mencantumkan Excel dan PDF; status Excel dicatat sebagai lanjutan setelah menu Laporan PDF selesai.

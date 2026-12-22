# Pola UI turunan: transfer dari AUDIT, satu pesan mutasi terbaru, sinkronisasi form

**Status:** diterima 22 Desember 2026. Melanjutkan ADR 0009, ADR 0015, ADR 0018, dan ADR 0048.

## Konteks

Halaman Transfer dan form tulis memiliki kebutuhan tampilan yang belum diatur ADR sebelumnya: riwayat transfer yang jujur terhadap pasangan barisnya, satu pesan hasil mutasi yang tidak ganda, kontrol form yang tetap sinkron setelah reset form React 19, dan pembersihan parameter `?aksi=baru` tanpa menghilangkan filter halaman.

## Keputusan

- **Transfer terakhir dari AUDIT:** halaman Transfer mengelompokkan baris transfer berdasarkan status AUDIT (`getTransferStatuses`, `groupId`) lewat fungsi murni `lib/domain/transfer-groups.ts`, bukan menebak pasangan dari tanggal, nominal, atau keterangan. Dua transfer identik tetap menjadi dua grup; baris lama tanpa status AUDIT tetap menjadi grup tunggal konservatif. Grup yang statusnya tidak lengkap ditandai **"Transfer belum lengkap"**.
  - Riwayat membaca semua buku, termasuk buku nonaktif, agar pasangan lengkap tetap utuh; kartu saldo dan form transfer hanya memakai buku aktif.
  - Daftar dibatasi 20 baris tanpa memotong pasangan; badge menunjukkan "X baris" atau "X dari Y baris" bila ada yang belum lengkap.
  - Bila data gagal dibaca, riwayat, saldo, dan form disembunyikan dengan pesan yang jelas agar transfer tidak tampil keliru sebagai belum lengkap atau kosong.
- **Satu pesan mutasi terbaru:** pada daftar atau baris yang punya aksi edit dan hapus terpisah, hanya hasil mutasi terakhir yang ditampilkan (`latestMutationFeedback` + `useLatestMutationFeedback` di `lib/form-feedback.ts` dan `components/shell/write-panel.tsx`). Pesan lama hilang saat mutasi baru berhasil.
- **Sinkronisasi kontrol form:** `useActionSyncKey` (`hooks/use-action-sync-key.ts`) menaikkan key setelah setiap hasil aksi non-idle untuk grup radio, select, dan checkbox (Jenis transaksi, pilihan KK, periode iuran, buku transfer, checkbox konfirmasi) sehingga tampilan mengikuti state React setelah reset form React 19, tanpa menghapus isian pengguna.
- **Form edit transaksi controlled:** `useEditedActionFields` (`hooks/use-edited-action-fields.ts`) menyembunyikan error field lama begitu field terkait diedit dan mempertahankan perubahan pengguna setelah error; baseline edit mencegah error sesi edit sebelumnya bocor.
- **URL `?aksi=baru` berkonteks:** `hrefWithoutAksi` (`lib/navigation.ts`) hanya membuang parameter `aksi` saat panel ditutup atau aksi berhasil, sehingga `?buku=` atau `?kk=` tetap dipertahankan.

## Konsekuensi

- Tidak ada perubahan pada logika bisnis, validasi server, idempotensi, alur tulis, atau perhitungan saldo; tidak ada server action, endpoint, fetch, atau dependensi baru.
- Perilaku transfer, edit, dan hapus tetap mengikuti ADR 0009 dan ADR 0015.
- Sisa P3 dicatat di `docs/backlog-phase-2.md`: error non-field pada form edit transaksi belum dirender (perilaku lama), tes render React untuk hook sinkronisasi masih kontrak dan helper murni, dan form pemulihan pembayaran tertunda belum diuji di browser.

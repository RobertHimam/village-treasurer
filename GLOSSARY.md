# Kas RT

Bookkeeping for a single RT: monthly household dues split across several cash books, spending per book, and running balances.

## Language

Terms stay in Indonesian because they are the labels used in the app and in the spreadsheet; the English meaning follows in parentheses.

**Buku Kas** (cash book):
A place where money is held, with its own running balance and its own in/out report.
Example: Kas RT, Kas DANSOS, Kas 17-an.
_Avoid_: akun, dompet, bare "kas".

**Saldo Konsolidasi** (consolidated balance):
The sum of the balances of all Buku Kas, shown on the home page.

**Transaksi** (transaction):
A single event of money coming in or going out, recorded in exactly one Buku Kas.

**Transfer**:
A movement of money between two Buku Kas, recorded as a linked pair of Transaksi (out of the source book, into the destination book).
_Avoid_: pindah buku, unpaired "mutasi".

**KK** (household, from *Kartu Keluarga*):
One registered household that pays dues.
_Avoid_: warga, kepala keluarga, rumah.

**Iuran Wajib** (mandatory monthly dues):
The monthly dues of each KK, split automatically into Kas RT, Kas DANSOS, and Kas 17-an.
_Avoid_: iuran bulanan, setoran, iuran RT.

**Periode Iuran** (billing period):
The month that an Iuran Wajib pays for, separate from the date the money is received.

**Tunggakan** (arrears):
A Periode Iuran that a KK has not paid.

**Halaman Iuran Warga** (public dues page):
Halaman publik hanya-baca tanpa login yang menampilkan daftar seluruh KK (nomor rumah dan nama kepala keluarga) beserta status tiap Periode Iuran.
_Avoid_: portal warga, iuran publik.

**Menu Laporan** (reports menu):
Menu internal hanya-baca berisi empat laporan: Buku Kas, Rekap Iuran Bulanan, Tunggakan, dan Konsolidasi (ADR 0026).
_Avoid_: portal laporan, ekspor.

**Rekap Iuran Bulanan** (monthly dues recap):
Laporan per bulan berisi jumlah KK bayar, target, terkumpul, selisih, dan pecahan per buku; bulan sebelum batas `mulai_catat_per_kk` bersumber dari `REKAP_LEGACY`, bulan sejak batas dari `IURAN` (ADR 0038).
_Avoid_: laporan iuran, rekap lama.

**Periode Laporan** (reporting period):
Rentang waktu yang dipilih lewat satu pemilih periode global di Menu Laporan: Bulanan, Tahunan, atau Rentang bebas; bawaannya tahun berjalan (mode Tahunan) dan tersimpan di URL (ADR 0029).
_Avoid_: filter tanggal, periode cetak.

**Unduh PDF** (PDF export):
Aksi pada setiap laporan di Menu Laporan yang meminta server membuat file `.pdf` siap simpan atau kirim, lengkap dengan kop surat, periode, nomor halaman, dan baris tanda tangan (ADR 0028).
_Avoid_: cetak browser, print.

**Rekap Iuran** (Iuran page recap card):
Kartu **Rekap {Bulan Tahun}** di halaman Iuran untuk bulan berjalan WIB: target (tarif periode × KK aktif), terkumpul dari kuitansi bulan itu, jumlah KK aktif yang sudah bayar, persen, selisih, dan pecahan per buku (ADR 0049). Bukan **Rekap Iuran Bulanan** di Menu Laporan (ADR 0038).
_Avoid_: rekap laporan untuk kartu ini.

**Tunggakan teratas** (top arrears):
Daftar lima KK dengan total tunggakan terbesar di halaman Ringkasan, dihitung dari `getArrears`; daftar lengkapnya tetap di halaman Tunggakan (ADR 0049).

**Chip status** (status chip):
Label di topbar desktop yang dibaca dari server: "Tersinkron dengan spreadsheet" (produksi, titik emerald) atau "Mode demo" (amber). Menunjukkan mode aplikasi, bukan pemeriksaan sinkronisasi langsung (ADR 0048).

**Baris lama** (legacy row):
Baris transaksi lama di ledger yang tidak punya `ID Baris`; hanya-baca di aplikasi dan ditandai "Baris lama" di daftar transaksi (ADR 0050).
_Avoid_: baris lama untuk baris baru yang dibuat aplikasi.

**Transfer belum lengkap** (incomplete transfer):
Penanda di halaman Transfer untuk grup baris transfer yang status AUDIT-nya tidak lengkap. Pengelompokan memakai `groupId` dari AUDIT, bukan menebak dari tanggal atau nominal (ADR 0050).

**Onboarding** (panduan penggunaan):
Tur singkat langkah demi langkah dengan NextStepJS di dalam aplikasi internal yang memperkenalkan navigasi dan lima halaman inti (Ringkasan, Transaksi, Iuran, Tunggakan, Laporan), disesuaikan per peran, muncul otomatis sekali per akun di tiap browser, dan dapat diputar ulang lewat tombol Panduan (ADR 0039–0047).
_Avoid_: tutorial, walkthrough, welcome tour.

**Panduan** (onboarding replay):
Tombol di footer sidebar desktop dan drawer mobile yang memutar ulang Onboarding untuk peran yang sedang aktif kapan saja tanpa mengubah status selesai (ADR 0045).
_Avoid_: bantuan, help, tur ulang.

**Status Iuran Warga** (public dues status):
Status satu KK pada satu Periode Iuran di Halaman Iuran Warga: **Lunas** (ada baris `IURAN`, termasuk sebelum batas pencatatan), **Belum lunas** (periode wajib yang belum dibayar, termasuk bulan berjalan), **Tidak tercatat** (sebelum `mulai_catat_per_kk` tanpa baris `IURAN`, bukan utang), atau **Belum jatuh tempo** (bulan setelah bulan berjalan).
_Avoid_: menunggak untuk bulan berjalan, tidak bayar.

**DANSOS**:
The social-fund cash book for benefits to residents who are ill or bereaved.
_Avoid_: dana sosial, kas sosial.

**Kas 17-an**:
The dedicated cash book for the Independence Day celebration.
_Avoid_: kas agustusan, kas 17 agustus.

**Iuran Sampah** (waste collection fee):
A monthly expense of Kas RT for waste hauling, calculated per registered KK (not per KK that pays). It is already included in Iuran Wajib, so there is no separate waste income.
_Avoid_: retribusi sampah, iuran kebersihan.

**Beban Rutin** (routine expense):
A recurring monthly expense with a changing amount (Iuran Sampah, Iuran RW, fee iuran). Prepared as a draft to confirm, never posted automatically.

**Kuitansi** (receipt):
The unique proof number the system creates for every Iuran Wajib payment, which can be shown on screen to the resident right away.
_Avoid_: struk, nota, bukti transfer.

**Tab** (sheet tab):
One sheet inside the spreadsheet. The `KAS RT`, `KAS DANSOS`, and `KAS 17 AGUSTUS` tabs are ledgers; the other tabs (`KK`, `IURAN`, `TARIF`) hold supporting data.
_Avoid_: sheet, halaman.

**Kunci Tulis** (write lock):
The mechanism that lets only one process write to the spreadsheet at a time, so two people saving at once do not overwrite each other.
_Avoid_: lock, mutex.

**ID Baris** (row ID):
The unique code (uuid) on every row the app writes, used so that re-saving does not create duplicate rows.
_Avoid_: id transaksi, nomor urut.

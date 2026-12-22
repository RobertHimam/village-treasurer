# Rancangan — Menu Laporan dan Ekspor PDF

**Status:** disetujui 18 Desember 2026.
**Sumber keputusan:** ADR 0003, 0012, 0015, 0016, 0017, 0018, 0026-0038; `GLOSSARY.md`; PRD §2, §3.9, §4.1-4.3, §5.2, §5.4, §6.

## 1. Ringkasan

Menu internal hanya-baca di `/laporan` berisi empat laporan dalam satu halaman bertab: **Buku Kas**, **Rekap Iuran Bulanan**, **Tunggakan**, dan **Konsolidasi**. Semua laporan memakai satu **Periode Laporan** global dan dapat diunduh sebagai file **PDF** yang dibuat di server. Ekspor Excel ditunda ke tahap berikutnya.

## 2. Pengguna dan akses

| Pengguna | Cara akses | Yang bisa dilakukan |
| --- | --- | --- |
| Bendahara | Login, sidebar grup **Laporan** > **Laporan** (`/laporan`) | Melihat keempat laporan dan mengunduh PDF |
| Ketua RT | Sama dengan Bendahara | Melihat keempat laporan dan mengunduh PDF |
| Tanpa sesi | Membuka `/laporan` atau rute PDF | Ditolak: dialihkan ke `/login` atau mendapat respons belum login |

- Tidak ada peran atau akun baru; Supabase tetap hanya `bendahara` dan `ketua_rt` (ADR 0019, 0030).
- Menu Laporan hanya-baca: tidak ada aksi tulis, tidak menulis ke Google Sheets maupun `AUDIT`.
- Guard auth tidak mengecualikan `/laporan` atau `/laporan/pdf`; hanya `/iuran-warga` yang tetap publik (ADR 0025, 0030).
- Rute PDF wajib memeriksa sesi dan peran di server, bukan hanya menyembunyikan tombol.

## 3. Navigasi, rute, dan URL

- Sidebar: grup baru **Laporan** setelah **Iuran** dan sebelum **Data**, satu item **Laporan** menuju `/laporan` (ADR 0030, 0037).
- `/laporan` memuat empat tab: **Buku Kas** (bawaan), **Rekap Iuran Bulanan**, **Tunggakan**, **Konsolidasi** (ADR 0037).
- Parameter URL:

| Parameter | Nilai | Bawaan |
| --- | --- | --- |
| `laporan` | `buku-kas`, `rekap-iuran`, `tunggakan`, `konsolidasi` | `buku-kas` |
| `periode` | `bulanan`, `tahunan`, `rentang` | `tahunan` |
| `tahun` | `YYYY` | tahun berjalan (WIB, `todayISO()`) |
| `bulan` | `1`-`12` (mode `bulanan`) | bulan berjalan |
| `dari`, `sampai` | `YYYY-MM-DD` (mode `rentang`) | awal/akhir tahun berjalan |
| `buku` | ID buku dari tab `BUKU` (tab Buku Kas) | buku aktif pertama, lalu buku pertama |

- Berpindah tab tidak mereset periode atau buku; semua pilihan ada di URL dan dapat dimuat ulang/dibagikan.
- Nilai parameter yang tidak dikenal atau tidak valid jatuh ke nilai bawaan yang aman tanpa error server (ADR 0029). Rentang dengan `dari` > `sampai` kembali ke periode bawaan dan menampilkan pesan singkat.
- Unduhan: rute **`GET /laporan/pdf`** dengan parameter yang sama seperti layar (ADR 0028). Respons sukses: `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="laporan-<jenis>-<periode>.pdf"` dengan nama file ASCII yang aman, serta `Cache-Control: private, no-store`.
- Tombol **Unduh PDF** memakai komponen klien yang memanggil rute tersebut, menonaktifkan tombol saat proses, mengunduh berkas bila sukses, dan menampilkan pesan kesalahan di halaman bila gagal (tidak berpindah ke halaman error mentah).

## 4. Periode Laporan

Satu pemilih periode global untuk keempat laporan (ADR 0029):

| Mode | Rentang tanggal | Label contoh |
| --- | --- | --- |
| **Bulanan** | tanggal 1 sampai hari terakhir bulan terpilih | Bulanan - Desember 2026 |
| **Tahunan** | 1 Januari sampai 31 Desember tahun terpilih | Tahunan - 2026 |
| **Rentang bebas** | `dari` sampai `sampai`, inklusif | 01/07/2026 - 30/09/2026 |

- Bawaan: **Tahunan tahun berjalan**. Pada 18 Desember 2026, bawaannya Tahunan 2026.
- Batas periode dihitung dalam tanggal ISO; perbandingan tanggal inklusif.
- Layar dan PDF selalu memakai periode terpilih yang sama.

## 5. Isi tiap laporan

### 5.1 Buku Kas (ADR 0031)

- Pemilih buku menampilkan semua buku dari tab `BUKU`, termasuk buku nonaktif; bawaan mengikuti pola halaman Transaksi.
- Sumber data: baris ledger buku terpilih melalui `deps.ledgers.read(book.tab)` yang sama dengan halaman Buku Kas/Transaksi, dengan cache yang ada.
- **Saldo awal** = `Saldo` baris terakhir sebelum tanggal mulai periode (Rp 0 bila belum ada baris).
- Baris laporan = baris ledger dengan tanggal di dalam periode, urut sesuai urutan baris di tab.
- **Saldo akhir** = saldo baris terakhir di dalam periode; bila tidak ada transaksi, sama dengan saldo awal.
- Tabel layar dan PDF: kolom **Tanggal**, **Nama Kegiatan**, **Pemasukan**, **Pengeluaran**, **Saldo**; baris pertama **Saldo Awal** per tanggal mulai, lalu transaksi periode (PRD §3.9).
- Ringkasan di layar dan PDF: Saldo Awal, Total Masuk, Total Keluar, Saldo Akhir.
- Bila tidak ada transaksi pada periode: tetap tampilkan baris Saldo Awal dan catatan "Tidak ada transaksi pada periode ini"; PDF tetap dibuat.
- Bila `ledger.broken` atau `findRowGap(rows)` tidak null: tampilkan alert peringatan yang sama dengan halaman Transaksi; PDF ditolak (ADR 0036).

### 5.2 Rekap Iuran Bulanan (ADR 0038)

- Bulan yang ditampilkan: semua bulan kalender dalam periode (Bulanan = satu bulan; Tahunan = Januari-Desember; Rentang bebas = setiap bulan yang beririsan dengan rentang).
- Sumber tiap bulan mengikuti batas `mulai_catat_per_kk` (bulan batas dihitung dengan aturan `resolveRecordingStart` yang ada):
  - bulan **sebelum** bulan batas: tab `REKAP_LEGACY`;
  - bulan **sejak** bulan batas: tab `IURAN`.
- Untuk data 2026 saat ini (`mulai_catat_per_kk = 2026-12-01`): Januari-November dari `REKAP_LEGACY`, Desember dari `IURAN`.
- Kolom layar dan PDF (PRD §3.9): **Bulan**, **Sumber**, **Jumlah KK Bayar**, **Target**, **Terkumpul**, **Selisih**, **Kas RT**, **DANSOS**, **17-an**.
  - `Sumber` berisi label `REKAP_LEGACY` atau `IURAN` per baris.
  - `Target` = jumlah KK aktif saat ini x tarif periode (`rateForPeriod`); `Selisih` = `Terkumpul` - `Target` (negatif berarti kurang).
  - Bulan bersumber `REKAP_LEGACY`: angka dari kolom `Jumlah KK Bayar`, `Total`, `Kas RT`, `DANSOS`, `17-an` baris bulan itu.
  - Bulan bersumber `IURAN`: jumlah KK unik yang punya baris `IURAN` pada periode itu; `Terkumpul` = total `Nominal`; pecahan per buku mengikuti tarif baris tersebut (`Kas RT`, `DANSOS`, `17-an` dari `TARIF` lewat `rateId`/`rateForPeriod`).
- Bulan sebelum batas yang tidak punya baris `REKAP_LEGACY`: tampil "tidak ada data" pada kolom angka, bukan Rp 0, dengan catatan di layar dan PDF.
- Periode tanpa tarif: tampilkan peringatan di layar dan catat di PDF; sel target/selisih dikosongkan, angka terkumpul tetap tampil bila ada (ADR 0036).

### 5.3 Tunggakan (ADR 0032, 0033)

- Tahun laporan = tahun dari tanggal akhir Periode Laporan. Contoh: Tahunan 2026, Bulanan Desember 2026, dan rentang Juli 2025-Juni 2026 memakai tahun laporan 2026.
- Data dari `getArrears(deps, tahunLaporan)` yang sama dengan halaman Tunggakan; tidak ada perhitungan terpisah.
- Isi: ringkasan (Total Tunggakan, Jumlah KK Menunggak, Jumlah Periode Belum Bayar, Batas Pencatatan) dan tabel **daftar tunggakan** dengan kolom seperti halaman Tunggakan: **No Rumah**, **KK**, **Periode Belum Bayar**, **Periode Tertua**, **Total**.
- Matriks bayar 12 bulan tidak ditampilkan di laporan maupun PDF.
- Aturan tetap: hanya KK aktif, hanya periode yang sudah lewat (bulan berjalan belum menunggak), dan batas `mulai_catat_per_kk` berlaku (PRD §3.6, ADR 0017, 0021).
- Bila tidak ada KK menunggak: tampilkan keadaan kosong yang jelas (mis. "Semua KK aktif sudah lunas untuk periode yang lewat"); PDF tetap dibuat dengan catatan tersebut.
- Periode tanpa tarif: peringatan di layar dan catatan di PDF; PDF tetap dibuat (ADR 0036).

### 5.4 Konsolidasi (ADR 0034)

- Saldo akhir setiap buku kas dan total **Saldo Konsolidasi** per **tanggal akhir Periode Laporan** (Tahunan 2026 = 31/12/2026; Bulanan = akhir bulan terpilih; Rentang bebas = `sampai`).
- Saldo tiap buku = `Saldo` baris ledger terakhir yang tanggalnya <= tanggal acuan; bila tidak ada baris sampai tanggal itu, Rp 0.
- Tabel layar dan PDF: **Buku Kas** dan **Saldo per <tanggal acuan>**, semua buku dari tab `BUKU`, ditutup baris **Total Saldo Konsolidasi**.
- Judul dan kop PDF/layar menyebut tanggal acuan dengan jelas agar tidak tertukar dengan posisi hari ini.
- Pemeriksaan rantai saldo dan baris kosong sama seperti Buku Kas; bila rusak, tampilkan peringatan dan tolak PDF (ADR 0036).

## 6. Sumber data dan logika

- Tidak ada tab atau kolom baru di Google Sheets; tidak ada perubahan skema Supabase; tidak ada penulisan data.
- Tab `REKAP_LEGACY` dibaca lewat repositori baca baru dengan `SheetCache` single-flight dan kunci cache sendiri (`tab:REKAP_LEGACY`), mengikuti pola repositori yang ada.
- Fungsi domain murni baru (mis. `lib/domain/reports.ts`) untuk: parsing/validasi Periode Laporan, pemotongan laporan Buku Kas (saldo awal/akhir), penyusunan baris Rekap Iuran Bulanan, dan baris Konsolidasi. Fungsi ini memakai ulang `rateForPeriod`, `resolveRecordingStart`, `monthKeyOf`, `todayISO`, `findChainBreak`, `findRowGap`, `bookBalance`, `formatRupiah`, `formatDateID`.
- Layanan `lib/sheets/service.ts` menyediakan fungsi laporan yang membaca data lewat repositori yang ada. **Layar dan rute PDF memanggil fungsi layanan yang sama** sehingga angka tidak bisa berbeda (ADR 0003).
- Sumber data yang dipakai: `BUKU`, ledger tiap buku, `KK`, `TARIF`, `IURAN`, `REKAP_LEGACY`, `PENGATURAN` (`mulai_catat_per_kk`).
- Semua tanggal memakai `todayISO()` zona WIB.

## 7. Pembuatan dan tata letak PDF

- Dibuat di server pada rute `app/laporan/pdf/route.ts` (runtime Node), memakai satu pustaka PDF JavaScript untuk Node yang berjalan di Vercel tanpa Chromium/headless browser. Pustaka dipilih saat implementasi; tidak ada layanan PDF eksternal.
- Ukuran kertas A4: laporan Buku Kas, Tunggakan, dan Konsolidasi potret; Rekap Iuran Bulanan lanskap agar 9 kolom terbaca. Margin cukup untuk cetak.
- Setiap halaman: **kop surat** dengan teks `RT 31 / RW 06`, `Perum Surya Residence`, `Damarsi Buduran Sidoarjo`; judul laporan; baris periode/tanggal acuan; nomor halaman (`Halaman X dari Y`).
- Tabel: header kolom diulang saat pindah halaman; angka rata kanan dengan format `Rp 1.234.567`; tanggal `dd/mm/yyyy`; teks bahasa Indonesia; baris tidak terpotong di tengah.
- Blok tanda tangan di akhir laporan (halaman terakhir): dua kolom **Ketua RT** dan **Bendahara**, masing-masing dengan ruang kosong untuk tanda tangan; tanpa nama, tempat, atau tanggal otomatis (ADR 0035).
- Nama file: `laporan-<jenis>-<periode>.pdf`, mis. `laporan-buku-kas-tahunan-2026.pdf`, `laporan-tunggakan-2026.pdf`; karakter non-ASCII/berbahaya dibuang.
- Kebijakan gagal (ADR 0036):
  - Data rusak (Sheets gagal dibaca, rantai saldo rusak, baris kosong): rute mengembalikan kesalahan yang bisa dibaca (JSON `{ error, code }` dengan status 4xx/5xx yang sesuai), tidak pernah mengirim PDF sebagian/kosong; UI menampilkan pesannya.
  - Peringatan ringan (periode tanpa tarif, tidak ada tunggakan, tidak ada transaksi, `REKAP_LEGACY` tidak punya baris bulan itu): PDF tetap dibuat dan catatan dicantumkan di dalam PDF.

## 8. Tampilan dan perilaku layar

- Layar mengikuti sistem visual **ADR 0048** (Inter, token warna baru, kartu `rounded-2xl`, ring fokus biru, reduced-motion; ADR 0016 sudah digantikan) dan pola halaman ADR 0018. **PDF laporan tidak berubah** format, isi, maupun rutenya oleh redesign ini.
- Judul halaman `Laporan`; tab memakai komponen `Segmented`/tautan yang ada; pemilih periode (mode, bulan/tahun, atau tanggal mulai-selesai) dan pemilih buku berada di atas konten tab.
- Satu tombol utama **Unduh PDF** per tab aktif, tersedia untuk Bendahara dan Ketua RT, ukuran sentuh minimal 44px. Chip **"Angka layar = angka PDF"** tampil di samping judul laporan hanya bila PDF untuk tab/periode itu tersedia (tidak diblokir data rusak).
- Di bawah `sm` (360px): setiap laporan dirender sebagai kartu bertumpuk, bukan tabel melebar, mengikuti aturan ADR 0018. Di `sm` ke atas: tabel penuh.
- Aksesibilitas: satu `h1`, heading bagian `h2`, tabel dengan `caption` (bisa `sr-only`), `th scope`, tombol berlabel jelas, fokus terlihat, status memuat dan kesalahan diumumkan.
- Keadaan kosong, memuat, dan gagal memakai `EmptyState`, skeleton, dan `Alert` yang ada; pesan kesalahan tidak membocorkan detail teknis/rahasia.
- Mode demo (`LOCAL_DEMO=true`): halaman dan PDF bekerja dengan data demo; seed `REKAP_LEGACY` demo boleh diisi agar dua era rekap terlihat saat demo.

## 9. Di luar lingkup

- Ekspor Excel `.xlsx` (ADR 0027; ditunda).
- Akses publik atau tanpa login ke laporan keuangan (ADR 0030).
- Nama penanda tangan, tempat/tanggal otomatis, gambar tanda tangan, atau kunci baru di `PENGATURAN` (ADR 0035).
- Perubahan pada halaman input, `iuran-warga`, rumus Tunggakan, tarif, atau skema spreadsheet.
- Grafik, pengiriman email/WhatsApp, dan audit untuk aksi baca.
- Deploy produksi dilakukan terpisah setelah implementasi dan tinjauan selesai.

## 10. Verifikasi yang diharapkan

- `npm test`, `npm run lint`, `npm run build` bersih.
- Tes domain: batas periode (bulanan/tahunan/rentang, tanggal tidak valid), saldo awal/akhir Buku Kas, baris Rekap dua era berdasarkan `mulai_catat_per_kk`, `Selisih`, Konsolidasi per tanggal acuan.
- Tes layanan: data tiap tab, pembacaan `REKAP_LEGACY` lewat cache, pemanggilan layar dan PDF memakai fungsi yang sama, tidak ada panggilan tulis.
- Tes PDF: file valid (`%PDF-`), berisi kop surat, periode, judul, angka sesuai data, nomor halaman, dan blok tanda tangan `Ketua RT`/`Bendahara`; laporan rusak ditolak tanpa PDF.
- Tes guard: `/laporan` dan `/laporan/pdf` tanpa sesi dialihkan/ditolak; Bendahara dan Ketua RT bisa membuka dan mengunduh.
- Pemeriksaan browser lokal (desktop 1440px dan 360px): tab, pemilih periode, pemilih buku, keadaan kosong/peringatan, tombol Unduh PDF; data nyata tidak diubah.
- Tinjauan kode (Senku), keamanan (L), dan UI/UX (Nanami) sebelum disetujui.

## 11. Jejak keputusan

| No | Topik | Keputusan terkunci | ADR |
| --- | --- | --- | --- |
| Q1 | Cakupan menu | Satu menu Laporan berisi empat laporan: Buku Kas, Rekap Iuran Bulanan, Tunggakan, Konsolidasi | ADR 0026 |
| Q2 | Format ekspor | PDF dulu; Excel ditunda | ADR 0027 |
| Q3 | Cara ekspor | PDF dibuat di server dan diunduh langsung sebagai file | ADR 0028 |
| Q4 | Periode | Satu filter global (Bulanan, Tahunan, Rentang bebas), bawaan tahun berjalan, di URL | ADR 0029 |
| Q5 | Rute dan menu | `/laporan`, grup sidebar Laporan setelah Iuran; Bendahara dan Ketua RT, login, hanya-baca | ADR 0030 |
| Q6 | Buku Kas | Satu buku per laporan lewat pemilih buku; PDF buku terpilih | ADR 0031 |
| Q7 | Tunggakan | Ringkasan + daftar tunggakan saja; matriks tidak masuk laporan | ADR 0032 |
| Q8 | Tahun Tunggakan | Tahun dari tanggal akhir Periode Laporan | ADR 0033 |
| Q9 | Konsolidasi | Saldo akhir tiap buku + total per tanggal akhir Periode Laporan | ADR 0034 |
| Q10 | Tanda tangan | Kop RT 31 / RW 06; jabatan Ketua RT dan Bendahara dengan ruang kosong | ADR 0035 |
| Q11 | Data bermasalah | Tolak PDF untuk data rusak; peringatan ringan tetap tampil/dicatat | ADR 0036 |
| Q12 | Bentuk halaman | Empat tab dalam satu halaman `/laporan` | ADR 0037 |
| Q13 | Sumber Rekap Iuran | Ikut batas `mulai_catat_per_kk`: sebelum batas `REKAP_LEGACY`, sejak batas `IURAN` | ADR 0038 |

## 12. Catatan dokumen

- PRD §5.4 sudah diperbarui agar memakai batas `mulai_catat_per_kk`, bukan Jan-Jun yang tetap, sesuai ADR 0038. PRD §2, §3.9, dan §10 juga sudah diselaraskan dengan ADR 0026-0038.
- PRD §3.9 tetap mencantumkan Excel dan PDF; status Excel sebagai lanjutan dicatat di ADR 0027.
- Redesign UI 22 Desember 2026 (ADR 0048–0050) hanya menyentuh tampilan layar `/laporan` (token, komponen, chip "Angka layar = angka PDF"); angka dan berkas PDF tetap sama.

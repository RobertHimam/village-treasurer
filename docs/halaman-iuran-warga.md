# Rancangan — Halaman Iuran Warga

**Status:** disetujui 18 Desember 2026.
**Sumber keputusan:** ADR 0019–0025, `GLOSSARY.md`, PRD §3.4–3.6 dan §5.4, ADR 0011, 0017, 0018, 0048 (menggantikan ADR 0016 untuk tampilan).

## 1. Ringkasan

Halaman publik hanya-baca di `/iuran-warga` yang menampilkan status iuran bulanan seluruh KK aktif (nomor rumah, nama kepala keluarga, status tiap bulan) tanpa login, tanpa data kas, dan tanpa nominal atau bukti pembayaran.

## 2. Pengguna dan akses

| Pengguna | Cara akses | Yang dilihat |
| --- | --- | --- |
| Warga / publik | Buka tautan `/iuran-warga` tanpa login | Halaman publik yang sama |
| Bendahara | Login, lalu menu sidebar **Iuran Warga** di grup **Iuran** (tab baru), atau tautan publik | Halaman publik yang sama |
| Ketua RT | Sama dengan Bendahara | Halaman publik yang sama |

- Tidak ada akun atau peran `warga`; Supabase tetap hanya menyimpan akun `bendahara` dan `ketua_rt` (ADR 0019).
- Halaman hanya-baca: tidak ada aksi tulis.
- Guard autentikasi mengecualikan `/iuran-warga`; rute lain tetap wajib login (ADR 0025).
- Halaman publik berdiri sendiri dengan header publik sederhana (identitas RT, judul, pemilih tahun), tanpa sidebar admin; pengunjung yang login pun melihat tampilan publik yang sama (ADR 0025).
- Halaman mengirim `noindex` agar tidak diindeks mesin pencari (ADR 0025).

## 3. Isi halaman

- **Tahun:** default tahun berjalan; pemilih berisi tahun berjalan ditambah tahun-tahun yang punya baris `IURAN` (saat ini hanya 2026), terbaru lebih dulu; dibawa sebagai `?tahun=YYYY`; menampilkan Januari–Desember (ADR 0022).
- **Tabel:** satu baris per KK aktif, kolom: Nomor Rumah, Nama Kepala Keluarga, Jan–Des. Urutan mengikuti tab `KK` (saat ini terurut nomor rumah).
- **Legenda status** dijelaskan di halaman.
- **Tidak ditampilkan:** nominal iuran, total pembayaran, tanggal bayar, nomor kuitansi, data kas/saldo buku, tautan ke halaman internal (ADR 0023).
- **Tidak ditampilkan:** KK nonaktif (ADR 0024).

## 4. Aturan status bulanan

Untuk setiap sel KK × bulan, periksa berurutan (ADR 0021, 0024):

| Urutan | Kondisi | Status |
| --- | --- | --- |
| 1 | Ada baris `IURAN` untuk KK dan periode itu (termasuk bulan sebelum batas pencatatan) | **Lunas** |
| 2 | Bulan setelah bulan berjalan | **Belum jatuh tempo** |
| 3 | KK punya `Tanggal Mulai` dan bulan sebelum bulan bergabung | **Belum jatuh tempo** |
| 4 | Bulan sebelum `mulai_catat_per_kk` (saat ini 2026-12-01) dan tidak ada `IURAN` | **Tidak tercatat** |
| 5 | Tidak ada tarif yang berlaku untuk periode itu | **Belum ada tarif** (tidak dilabeli belum lunas) |
| 6 | Selain itu: KK aktif, sudah bergabung, periode wajib, belum ada `IURAN` (termasuk bulan berjalan) | **Belum lunas** |

- Bulan berjalan dihitung dengan tanggal hari ini di zona WIB (`todayISO()`).
- Label **Belum lunas** untuk bulan berjalan tidak mengubah perhitungan Tunggakan internal, yang tetap hanya menghitung periode yang sudah lewat (PRD §3.6, ADR 0021).
- Nilai `mulai_catat_per_kk` dibaca dari tab `PENGATURAN` (ADR 0017).
- KK dengan `Aktif = FALSE` tidak ikut dihitung/ditampilkan (ADR 0024).
- `Tanggal Mulai` kosong berarti tidak ada batas bulan bergabung (saat ini semua 97 KK).

## 5. Sumber data dan logika

- Data bisnis tetap di Google Sheets; halaman publik membaca `KK`, `IURAN`, `TARIF`, `PENGATURAN` lewat lapisan baca yang ada (ADR 0014, 0015, PRD 4.3). Tidak ada data bisnis baru di Supabase.
- Status publik dihitung dengan fungsi domain murni tersendiri yang memakai ulang helper yang ada (`todayISO`, `monthKeyOf`, `rateForPeriod`, `periodCode`). Fungsi tunggakan internal (`deriveArrears`) tidak diubah karena aturan bulan berjalan dan KK nonaktif di halaman publik berbeda (ADR 0021, 0024).
- Kondisi saat ini: 97 KK aktif, `Tanggal Mulai` kosong, 891 baris `IURAN` tahun 2026, `mulai_catat_per_kk = 2026-12-01`; halaman publik hanya menampilkan tahun 2026.

## 6. Navigasi dan rute

- Rute publik: halaman `/iuran-warga` di luar shell `(app)` agar tidak memanggil `requireUser()` (ADR 0025).
- Menu sidebar: item **Iuran Warga** di grup **Iuran** (`components/shell/navigation.tsx`), membuka `/iuran-warga` di tab baru (`target="_blank"`, `rel="noopener noreferrer"`), terlihat untuk kedua peran yang login (ADR 0025).
- `lib/supabase/proxy.ts`: kecualikan `/iuran-warga` dari pengalihan ke `/login` (ADR 0025).
- `noindex`: metadata halaman publik (ADR 0025).

## 7. Tampilan dan perilaku

- Ikuti sistem visual **ADR 0048** (Inter, canvas `#F6F8FB`, kartu `rounded-2xl`, aksen biru/navy, light mode; ADR 0016 sudah digantikan) dan pola matriks Tunggakan (simbol/teks per sel, bukan warna saja, dengan teks pembaca layar).
- **Topbar publik:** header putih berisi identitas RT 31 / RW 06 dan judul **Iuran Warga**. Pemilih tahun memakai pil `Segmented` di desktop dan dropdown GET (`components/public-dues/public-year-select.tsx`) di mobile, tetap membawa `?tahun=YYYY` (ADR 0022).
- **Legenda** menjelaskan lima status di halaman: Lunas, Belum lunas, Tidak tercatat, Belum jatuh tempo, dan Belum ada tarif.
- **Tabel 12 bulan:** di desktop tabel penuh; di mobile kolom identitas (nomor rumah dan nama) tetap menempel di kiri (`sticky`) saat tabel digulir horizontal, dan tampilan otomatis menggulir ke bulan terbaru saat dimuat. Januari–Desember tetap ada di DOM (bukan dihapus di mobile).
- Halaman tetap `noindex`, tanpa sidebar/topbar admin, tanpa tur onboarding, tanpa nominal, nomor kuitansi, ID internal, atau data kas (ADR 0023, 0025). Aturan akses dan privasi ADR 0019–0025 tidak berubah.
- Responsif mulai 360px.
- Saat data gagal dibaca atau Sheets belum siap, halaman publik menampilkan pesan ramah tanpa detail internal/konfigurasi.
- Cache baca 60 detik yang ada tetap berlaku (PRD 4.3).

## 8. Di luar lingkup

- Tidak ada login/akun warga, tidak ada aksi tulis, tidak ada data kas/saldo buku, tidak ada nominal/tanggal/kuitansi, tidak ada ekspor, tidak ada halaman detail per KK (ADR 0019, 0023).

## 9. Jejak keputusan

| No | Topik | ADR |
| --- | --- | --- |
| Q1 | Publik tanpa akun warga | ADR 0019 |
| Q2 | Daftar seluruh KK | ADR 0020 |
| Q3 | Aturan status bulanan | ADR 0021 |
| Q4 | Pemilih tahun | ADR 0022 |
| Q5 | Hanya status, tanpa rincian pembayaran | ADR 0023 |
| Q6 | KK nonaktif & bergabung tengah tahun | ADR 0024 |
| Q7 | Rute `/iuran-warga` dan menu sidebar | ADR 0025 |

## 10. Sebelum dibuka ke warga

- Halaman sudah di-deploy ke Vercel (domain utama `https://admin-rt-31.vercel.app`, alamat `/iuran-warga`) dan PRD §2 (peran) serta §7 (di luar lingkup) sudah diperbarui sesuai ADR 0019.
- Penyesuaian tampilan 22 Desember 2026 mengikuti ADR 0048 (Inter, topbar publik, pemilih tahun mobile, legenda lima status, kolom identitas sticky); aturan data, status, dan privasi tidak berubah.

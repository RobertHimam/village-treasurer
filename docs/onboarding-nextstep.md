# Rancangan — Onboarding Pengguna dengan NextStepJS

**Status:** disetujui 19 Desember 2026.
**Sumber keputusan:** ADR 0014, 0018, 0019, 0025, 0030, 0039–0047, 0048; `GLOSSARY.md`; PRD §2, §3.13, §6.
**Pustaka:** [NextStepJS](https://nextstepjs.com/docs) (`nextstepjs` 2.3.0 + peer `motion`).

## 1. Ringkasan

Menambahkan **Onboarding** berupa tur langkah demi langkah memakai NextStepJS untuk Bendahara dan Ketua RT setelah login. Tur memperkenalkan navigasi dan lima halaman inti (Ringkasan, Transaksi, Iuran, Tunggakan, Laporan), menyesuaikan isi dengan peran, mulai otomatis sekali per akun di tiap browser, dan dapat diputar ulang lewat tombol **Panduan** di sidebar/drawer.

## 2. Pengguna dan akses

| Pengguna | Yang dilihat saat onboarding |
| --- | --- |
| Bendahara | Tur dengan langkah aksi tulis: menyorot tombol **Catat transaksi** dan **Terima iuran** |
| Ketua RT | Tur dengan penegasan hanya-baca: cara membaca data, memantau tunggakan, dan mengunduh laporan; tanpa langkah yang menyorot tombol tulis yang tidak ada |
| Tanpa sesi / publik | Tidak terpengaruh: `/login` dan `/iuran-warga` tidak memuat tur atau pustaka onboarding |

- Tidak ada peran, akun, atau menu baru (ADR 0039).
- Onboarding hanya-baca: tidak menulis ke Google Sheets, Supabase, maupun `AUDIT`; tidak ada server action baru (ADR 0041).
- Halaman publik `/iuran-warga` di luar cakupan (ADR 0039).

## 3. Pemicu, status, dan pemutaran ulang (ADR 0040, 0041, 0045, 0046)

- **Mulai otomatis satu kali** setelah pengguna masuk, ketika halaman internal pertama dimuat (saat ini `/transaksi`), jika akun tersebut belum ditandai selesai di browser itu.
- **Status selesai** disimpan di `localStorage` dengan kunci `kasrt.onboarding.v1:<userId>`:
  - `userId` adalah ID pengguna Supabase; mode demo memakai ID pengguna demo per peran (`d0000000-0000-4000-8000-000000000001` untuk Bendahara, `d0000000-0000-4000-8000-000000000002` untuk Ketua RT). Email tidak disimpan di kunci.
  - Nilai `"done"` ditulis saat tur selesai (**Selesai**), dilewati (**Lewati**), atau ditutup dengan **Esc**.
  - Jika `localStorage` tidak tersedia/melempar error, halaman tetap normal dan tur tetap berjalan tanpa menyimpan status (tidak pernah crash).
- **Tombol Panduan** ada di footer sidebar desktop dan drawer mobile, berdekatan dengan email, lencana peran, dan **Keluar**; tersedia di semua halaman internal untuk kedua peran. Tombol memulai tur untuk peran dan ukuran layar aktif, tidak mengubah status selesai, dan tidak melakukan apa pun bila tur sedang berjalan.
- **Mode demo:** perilaku sama seperti produksi; berganti peran di banner demo mengganti `userId` demo sehingga tur peran baru mulai otomatis satu kali bila belum pernah dilihat (ADR 0046).
- Alur login/logout dan redirect `/login` → `/transaksi` tidak diubah.

## 4. Urutan langkah dan isi tur (ADR 0039, 0042, 0044, 0047)

Tur memiliki **8 langkah** (indeks 0–7) dengan urutan sama untuk kedua peran dan kedua ukuran layar. Perpindahan halaman memakai `nextRoute`/`prevRoute` NextStepJS.

| # | Langkah | Halaman | Target | Perpindahan | Isi pokok |
| --- | --- | --- | --- | --- | --- |
| 1 | Pembuka | Halaman pendaratan (biasanya `/transaksi`) | Tanpa selector (kartu di tengah layar) | `nextRoute` tidak perlu; lanjut ke langkah 2 di halaman yang sama | Salam "Selamat datang di Kas RT 31", tujuan aplikasi, dan penjelasan peran: Bendahara bisa mencatat dan mengubah data; Ketua RT hanya membaca dan mengunduh laporan |
| 2 | Navigasi | Halaman yang sama | Desktop: `#tour-sidebar-nav` (sidebar); HP/tablet (<1024px): `#tour-menu-button` (tombol menu bilah atas) | `nextRoute: "/"` | Desktop: grup menu Ringkasan, Kas (Transaksi, Transfer, Buku Kas), Iuran (Iuran, Tunggakan, Tarif, Iuran Warga yang membuka tab baru), Laporan, Data (KK). HP/tablet: tombol menu membuka semua halaman yang sama; drawer tidak dibuka otomatis |
| 3 | Ringkasan | `/` | `#tour-ringkasan-header` | `nextRoute: "/transaksi"` | Kartu total saldo, iuran bulan ini, tunggakan, KK aktif; saldo per buku; transaksi terbaru. Kedua peran dapat membaca |
| 4 | Transaksi | `/transaksi` | `#tour-transaksi-header` | `prevRoute: "/"`, `nextRoute: "/iuran"` | Bendahara: tombol **Catat transaksi** di kanan atas untuk uang masuk/keluar, pilih buku lewat filter. Ketua RT: daftar transaksi per buku dan tampilan hanya-baca tanpa tombol pencatatan |
| 5 | Iuran | `/iuran` | `#tour-iuran-header` | `prevRoute: "/transaksi"`, `nextRoute: "/tunggakan"` | Bendahara: tombol **Terima iuran** untuk memilih KK dan periode; kuitansi dibuat otomatis. Ketua RT: daftar kuitansi dan pencarian; tanpa tombol penerimaan |
| 6 | Tunggakan | `/tunggakan` | `#tour-tunggakan-header` | `prevRoute: "/iuran"`, `nextRoute: "/laporan"` | Daftar KK menunggak dan matriks bayar; hanya periode yang sudah lewat yang dihitung, mengikuti batas pencatatan |
| 7 | Laporan | `/laporan` | `#tour-laporan-header` | `prevRoute: "/tunggakan"`, `nextRoute: "/"` | Empat tab: Buku Kas, Rekap Iuran Bulanan, Tunggakan, Konsolidasi; filter Periode Laporan global; tombol **Unduh PDF** tersedia untuk kedua peran |
| 8 | Penutup | `/` | Tanpa selector (kartu di tengah layar) | `prevRoute: "/laporan"` | "Tur selesai": pengguna dapat memutar ulang kapan saja lewat **Panduan**; tombol **Selesai** menandai selesai dan meninggalkan pengguna di Ringkasan |

**Aturan target:**
- Semua target adalah pembungkus header halaman (`PageHeader`) atau elemen navigasi yang **selalu dirender untuk kedua peran dan semua keadaan** (memuat, kosong, error), bukan tombol yang hanya ada untuk Bendahara. Tombol aksi disebut di teks langkah dan ikut tersorot di dalam header untuk Bendahara.
- `#tour-sidebar-nav` hanya dipasang pada `SidebarNav` di sidebar desktop; `SidebarNav` di drawer memakai id lain (`tour-drawer-nav`) agar tidak ada id ganda. `#tour-menu-button` dipasang pada tombol menu di bilah atas mobile.
- **Lewati/Esc di tengah tur tidak memindahkan halaman**; pengguna tetap di halaman saat itu. Menyelesaikan tur berakhir di Ringkasan (ADR 0047).
- Setiap langkah dengan selector memakai `disableInteraction: true` agar klik pada target tidak memicu aksi saat tur berjalan. `showSkip: true` di langkah 1–7; `showSkip: false` di langkah penutup.

## 5. Tampilan kartu tur (ADR 0043)

- Memakai kartu kustom NextStepJS (`cardComponent`) yang dibangun dari `Card`/`Button` aplikasi, ikon Lucide, **tanpa emoji**.
- Palet dan tipografi **ADR 0048** (menggantikan ADR 0016): latar putih, teks ink/slate, aksen biru `blue`/`blue-soft`, radius `rounded-2xl`, `shadow-lg`, light mode, tanpa gradient/glass; font **Inter** yang kini dimuat lewat `next/font/google`.
- Isi kartu: ikon langkah, judul, teks isi, panah `arrow` dari NextStepJS, indikator **Langkah X dari Y**, dan tombol kontrol:
  - **Lewati** (kiri atau kanan bawah; memanggil `skipTour`; disembunyikan di langkah penutup),
  - **Sebelumnya** (tidak tampil di langkah pertama; memanggil `prevStep`),
  - **Berikutnya** / **Mulai** (langkah pertama) / **Selesai** (langkah terakhir; memanggil `nextStep`).
- Ukuran kartu dibatasi lebar viewport dikurangi margin (aman di 360px), teks dapat membungkus, tombol minimal 44px, fokus terlihat, kontras teks memenuhi ADR 0048.
- Overlay di belakang sorotan memakai `shadowRgb="15, 23, 42"` (navy) dan `shadowOpacity="0.45"`; target disorot dengan `pointerPadding: 8`, `pointerRadius: 4`.
- Semua langkah bertarget memakai `scrollOffset: 12` agar cincin sorotan 8px di atas header/menu tidak terpotong tepi atas viewport; bila posisi gulir NextStepJS mendekatkan target ke tepi atas, provider menggeser halaman kembali sehingga jaraknya minimal 12px.
- Selama tur aktif, konten di belakang kartu diberi `inert` dan kartu berperan sebagai dialog modal; fokus masuk ke tombol utama kartu di tiap langkah dan Tab berputar di dalam kartu.
- Saat tur ditutup, fokus kembali ke tombol pemicu yang masih terlihat (misalnya tombol **Panduan** yang diklik). Bila tidak ada pemicu yang diingat (tur mulai otomatis atau ditutup dengan Esc) atau pemicu tersembunyi setelah resize, fokus jatuh ke tombol **Panduan** yang terlihat di desktop atau tombol menu `#tour-menu-button` di HP.
- Bila target menjadi tersembunyi karena jendela diubah ukurannya di tengah tur (misalnya sidebar desktop di bawah 1024px), tur tidak dimulai ulang; kartu digeser agar tetap berada di dalam viewport. Teks kartu tidak berganti varian sampai tur dimulai ulang (dicatat sebagai P3 di backlog).
- Hormati `prefers-reduced-motion`: transisi kartu singkat atau tanpa animasi saat pengguna meminta gerakan dikurangi.
- Navigasi keyboard NextStepJS tetap aktif (panah kiri/kanan pindah langkah, Esc melewati); tombol kartu dapat dijangkau dengan Tab. `disableConsoleLogs` diaktifkan agar konsol browser tetap bersih.

## 6. Arsitektur dan file yang disentuh

**Dependensi baru**
- `nextstepjs` `^2.3.0` dan `motion` (peer dependency, versi terbaru yang kompatibel dengan React 19) lewat `npm install nextstepjs motion`; pastikan versi dan API kartu kustom sesuai dokumentasi resmi saat implementasi.

**File baru**
- `lib/onboarding/storage.ts` — konstanta versi, pembuat kunci `kasrt.onboarding.v1:<userId>`, fungsi baca/tandai selesai dengan `try/catch` (menerima objek storage untuk tes).
- `components/onboarding/tour-card.tsx` — komponen klien kartu tur kustom (`step`, `currentStep`, `totalSteps`, `nextStep`, `prevStep`, `skipTour`, `arrow`).
- `components/onboarding/tours.tsx` — definisi empat varian tur: `onboarding-bendahara-desktop`, `onboarding-bendahara-mobile`, `onboarding-ketua-rt-desktop`, `onboarding-ketua-rt-mobile`; fungsi pemilih nama tur berdasarkan peran dan media query `(min-width: 1024px)`.
- `components/onboarding/onboarding-provider.tsx` — komponen klien berisi `NextStepProvider` + `NextStep`, kartu kustom, callback `onComplete`/`onSkip` yang menandai selesai (`localStorage`), dan efek mulai otomatis sekali per pemuatan untuk akun yang belum selesai. Menunggu media query terdeteksi sebelum memulai agar varian HP/desktop tepat; penjaga `ref` mencegah mulai ganda saat React strict mode.
- `components/onboarding/onboarding-help-button.tsx` — tombol **Panduan** klien yang memakai `useNextStep()` untuk memulai tur sesuai peran dan ukuran layar; tidak melakukan apa pun bila tur sedang aktif.

**File diubah**
- `app/(app)/layout.tsx` — membungkus isi shell dengan `OnboardingProvider` (props `userId` dan `role` dari `requireUser()`), sehingga tur hanya ada di halaman internal, bukan di `/login` atau `/iuran-warga`.
- `components/shell/sidebar-nav.tsx` — prop `id` opsional untuk `<nav>`; sidebar desktop memakai `tour-sidebar-nav`, drawer memakai `tour-drawer-nav`.
- `components/shell/mobile-nav.tsx` — `id="tour-menu-button"` pada tombol buka menu; drawer memakai `SidebarNav` dengan id `tour-drawer-nav`.
- `components/shell/sidebar-footer.tsx` — menampilkan tombol **Panduan** (`OnboardingHelpButton`, ikon Lucide `CircleHelp`, varian outline, lebar penuh, minimal 44px) di dekat email/peran dan tombol **Keluar**; otomatis hadir di sidebar dan drawer karena footer dipakai bersama.
- `components/shell/page-header.tsx` — prop `id` opsional untuk `<header>`.
- Lima halaman inti (`app/(app)/page.tsx`, `transaksi/page.tsx`, `iuran/page.tsx`, `tunggakan/page.tsx`, `laporan/page.tsx`) — memasang id `tour-ringkasan-header`, `tour-transaksi-header`, `tour-iuran-header`, `tour-tunggakan-header`, `tour-laporan-header` pada header di semua cabang render (normal, kosong, error, setup) agar target selalu ada.
- `package.json`, `package-lock.json` — dependensi baru.

**Alur data**
1. `AppLayout` server component membaca `user` lewat `requireUser()`, lalu merender `OnboardingProvider userId={user.id} role={user.role}`.
2. Provider menentukan `tourId` dari peran + media query, membaca status `localStorage`; bila belum selesai, memanggil `startNextStep(tourId)` setelah komponen terpasang.
3. NextStepJS menyorot target, berpindah halaman lewat `nextRoute`/`prevRoute`, dan memanggil `onComplete`/`onSkip`; provider menulis status selesai.
4. Tombol **Panduan** memanggil `startNextStep(tourId)` untuk memutar ulang.

## 7. Kebijakan gagal dan batasan

- `localStorage` gagal/diblokir → tidak ada error halaman; tur tetap berjalan tanpa menyimpan status.
- Target langkah selalu ada untuk kedua peran dan semua keadaan halaman; tidak ada langkah yang menunjuk elemen di drawer tertutup atau tombol khusus Bendahara.
- Tidak ada perubahan pada Google Sheets, Supabase, `AUDIT`, login/logout, alur redirect, Menu Laporan, `iuran-warga`, atau logika bisnis.
- Tidak ada pelacakan/analitik, tidak ada panggilan jaringan baru; `nextstepjs`/`motion` hanya dimuat di shell internal.
- CSP yang ada (`script-src 'self' 'unsafe-inline'`, `style-src 'self' 'unsafe-inline'`, tanpa koneksi eksternal) tetap berlaku; tidak ada penurunan kebijakan keamanan.

## 8. Di luar lingkup

- Onboarding untuk halaman publik `/iuran-warga` atau pengunjung tanpa login.
- Peran/akun baru, perubahan skema Supabase (kolom status onboarding di akun), atau sinkronisasi status lintas perangkat.
- Bahasa selain Indonesia, video, email, analitik, item menu baru, atau perubahan pada alur login.
- Perubahan pada fitur laporan, iuran, transaksi, atau halaman lain di luar penambahan id target dan tombol Panduan.

## 9. Verifikasi yang diharapkan

- `npm test`, `npm run lint`, `npm run build` bersih.
- Tes unit untuk helper penyimpanan (kunci berversi per akun/demo, baca/tandai selesai, `localStorage` melempar error) dan definisi tur (4 varian, 8 langkah, urutan, route, tidak ada emoji, target tidak menunjuk tombol khusus Bendahara, ketua_rt tidak diedukasi aksi tulis).
- Tes kontrak UI: `OnboardingProvider` hanya di layout internal (bukan root layout/publik), kartu kustom memakai komponen aplikasi dan label Indonesia, tombol minimal 44px, tombol **Panduan** ada di `SidebarFooter` dan memanggil `startNextStep`, id target terpasang di lima halaman inti.
- Browser nyata lokal mode demo di port **3215**:
  - Desktop 1440px dan HP 360px, untuk Bendahara dan Ketua RT: tur mulai otomatis di `/transaksi`, berpindah halaman sesuai urutan, target tersorot, kartu tidak overflow di 360px, tombol 44px.
  - Selesai/Lewati/Esc menandai selesai; reload tidak memunculkan tur otomatis lagi; akun/peran lain di browser yang sama tetap mendapat tur sendiri.
  - Tombol **Panduan** memutar ulang dari halaman mana pun (misalnya dari `/laporan`), termasuk setelah selesai; tur tidak dapat terbuka ganda.
  - Mode demo: berganti peran di banner menampilkan tur peran baru satu kali; banner demo tetap berfungsi.
  - Konsol bersih; tidak ada tulis ke Sheets/AUDIT; `/iuran-warga` dan `/login` tetap tanpa tur.
- Tinjauan kode (Senku), keamanan (L), dan UI/UX (Nanami) sebelum disetujui.

## 10. Jejak keputusan

| No | Topik | Keputusan terkunci | ADR |
| --- | --- | --- | --- |
| Q1 | Pengguna onboarding | Bendahara dan Ketua RT; isi disesuaikan peran; `/iuran-warga` di luar cakupan | ADR 0039 |
| Q2 | Pemicu | Mulai otomatis sekali setelah login; tombol Panduan untuk memutar ulang; mulai di halaman pendaratan | ADR 0040 |
| Q3 | Status selesai | `localStorage` per akun dan versi tur; Selesai/Lewati/Esc dihitung selesai; tanpa perubahan Supabase | ADR 0041 |
| Q4 | Cakupan halaman | Navigasi semua grup + lima halaman inti (Ringkasan, Transaksi, Iuran, Tunggakan, Laporan); menu lain diperkenalkan di langkah navigasi | ADR 0042 |
| Q5 | Kartu tur | Kartu kustom komponen aplikasi, sistem visual ADR 0048 (menggantikan ADR 0016), ikon Lucide, tanpa emoji, label Indonesia, overlay navy lembut, target 44px | ADR 0043, 0048 |
| Q6 | HP/tablet | Langkah responsif breakpoint 1024px: desktop sorot sidebar, HP/tablet sorot tombol menu + konten; drawer tidak dibuka otomatis | ADR 0044 |
| Q7 | Tombol Panduan | Di footer sidebar desktop dan drawer mobile, dekat akun/Keluar; semua halaman internal; kedua peran | ADR 0045 |
| Q8 | Mode demo | Sama seperti produksi; kunci per peran demo; berganti peran menampilkan tur peran baru sekali | ADR 0046 |
| Q9 | Akhir tur | Penutup di Ringkasan setelah Laporan; Selesai berakhir di Ringkasan; Lewati/Esc di tengah tetap di halaman saat itu | ADR 0047 |

## 11. Catatan dokumen

- `docs/PRD.md` sudah diperbarui: §2 (pengguna dan peran), §3.13 (Onboarding / Panduan penggunaan), §6 (Stack), dan §10 (referensi ADR 0039–0047).
- `GLOSSARY.md` sudah memuat istilah **Onboarding** dan **Panduan**; `docs/backlog-phase-2.md` mencatat status fitur ini.
- ADR 0039–0047 merangkum kesembilan keputusan di atas.
- **Penyelarasan redesign 22 Desember 2026:** tampilan kartu tur mengikuti ADR 0048 (Inter, token baru); tambahan `scrollOffset: 12`, `inert`, pemulihan fokus ke pemicu/fallback, dan penggeseran kartu saat target tersembunyi dicatat di §5 dan di ADR 0044/0045. Perilaku 8 langkah, target, auto-start, Selesai/Lewati/Esc, dan tombol **Panduan** tidak berubah. Sisa P3 (teks kartu bisa basi saat resize melintasi breakpoint di tengah tur) dicatat di `docs/backlog-phase-2.md`.

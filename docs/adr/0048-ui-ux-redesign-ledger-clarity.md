# Sistem visual "Ledger clarity, built for one hand" dan shell aplikasi

**Status:** diterima 22 Desember 2026. Menggantikan ADR 0016 (sistem visual); menyesuaikan ADR 0018 (shell) dan ADR 0043 (kartu tur).

## Konteks

Pengguna menyetujui desain baru dari kanvas pen.dev (`village-treasurer.pen`): "Ledger clarity, built for one hand". Desain ini mengganti bahasa visual ADR 0016 (IBM Plex Sans, aksen emas, radius kecil 0.25rem) dengan token dan komponen baru untuk semua layar di kanvas, tanpa mengubah logika bisnis, data, keamanan, atau format PDF laporan.

## Keputusan

- **Cakupan:** sistem visual baru berlaku untuk semua layar di kanvas: aplikasi internal, `/login`, `/iuran-warga`, kuitansi, sheet form (panel tulis), kartu onboarding, dan banner demo. **PDF laporan (`/laporan/pdf`) tidak berubah** format maupun isinya (ADR 0028, 0035).
- **Font:** **Inter** dimuat lewat `next/font/google` (`variable: --font-inter`, self-hosted oleh Next.js); CSP tetap `font-src 'self' data:`.
- **Token warna (light mode):**

  | Peran | Nilai |
  | --- | --- |
  | Canvas / latar | `#F6F8FB` |
  | Surface / kartu | `#FFFFFF` |
  | Ink / ink-soft / muted | `#0F172A` / `#334155` / `#64748B` |
  | Border / line-soft | `#E2E8F0` / `#EEF2F6` |
  | Blue / blue-soft | `#2563EB` / `#EFF6FF` |
  | Navy (panel gelap) | `#0B1B33` |
  | Emerald / emerald-soft | `#059669` / `#ECFDF5` |
  | Rose / rose-soft | `#E11D48` / `#FFF1F2` |
  | Amber / amber-soft | `#D97706` / `#FFFBEB` |

- **Bentuk dan kontrol:** kartu `rounded-2xl` dengan `shadow-card`; tombol dan kontrol `h-11 rounded-lg`; badge dan chip `rounded-full`; ikon Lucide; light mode; tanpa emoji, glass, atau gradient; angka memakai `tabular-nums`.
- **Fokus dan sentuh:** ring fokus biru lembut (`:focus-visible` outline 3px `rgba(37,99,235,0.25)`; kontrol memakai `focus-visible:ring-[4px] ring-blue/15`); target sentuh minimal 44px.
- **Motion:** transisi masuk halaman 220ms (`app/(app)/template.tsx` + `.page-enter`), sheet/drawer 280ms `cubic-bezier(0.22, 1, 0.36, 1)`, transisi mikro 150ms. `prefers-reduced-motion: reduce` menetapkan durasi animasi dan transisi 0ms.
- **Sidebar desktop (≥1024px):** lebar 240px, putih, label grup `RINGKASAN`, `KAS`, `IURAN`, `LAPORAN`, `DATA`; item aktif berwarna biru di atas `blue-soft`; footer berisi avatar inisial, email, pill peran, tombol **Panduan**, dan **Keluar**. Bagian yang bisa digulir memakai `data-sidebar-scroll`; navigasi memakai `#tour-sidebar-nav`.
- **Topbar desktop (56px, ≥1024px):** tanggal panjang Indonesia WIB di kiri (`formatDateLongID`, mis. "Selasa, 22 Desember 2026") dan **chip status** di kanan yang nilainya berasal dari server: produksi (bukan mode demo) menampilkan **"Tersinkron dengan spreadsheet"** dengan titik emerald; mode demo menampilkan **"Mode demo"** dengan titik amber. Chip ini menunjukkan mode aplikasi, bukan pemeriksaan sinkronisasi langsung. Ikon lonceng dihapus karena aplikasi tidak punya fitur notifikasi. Mobile tidak menampilkan chip maupun topbar ini.
- **Mobile (<1024px):** app bar berisi merek dan tombol menu 44px (`#tour-menu-button`) yang membuka drawer kiri (`#tour-drawer-nav`, berisi navigasi, akun, **Panduan**, **Keluar**), ditambah **bottom tab bar** tetap dengan lima item: Ringkasan, Transaksi, Iuran, Laporan, dan Menu (membuka drawer yang sama, tanpa id ganda). Konten mendapat padding bawah aman (`sm:pb-28 lg:pb-8`).
- **Banner demo:** tetap amber di paling atas, satu baris ringkas; di mobile salinannya "Mode demo: data sementara".
- **Halaman tanpa shell** (`/login`, `/iuran-warga`) memakai token dan font yang sama tanpa sidebar, topbar, bottom tab bar, atau tur onboarding.

## Konsekuensi

- ADR 0016 ditandai **superseded** oleh ADR ini; rujukan visual di ADR 0018 dan ADR 0043 mengikuti token dan komponen di sini.
- Kontrak tes UI yang menyebut kelas/warna lama diperbarui; tidak ada perubahan pada logika bisnis, validasi, URL, auth/role/redirect, cookie demo, CSP, header keamanan, skema data, atau PDF laporan.
- Tidak ada dependensi UI baru: Lucide, `motion`, dan `next/font/google` sudah tersedia di stack.
- Perubahan ini belum di-commit, di-push, atau di-deploy; verifikasi browser memakai mode demo (belum login Supabase nyata, Google Sheets nyata, atau Vercel produksi).

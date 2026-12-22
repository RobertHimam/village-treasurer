import {
  CalendarX2,
  CircleCheckBig,
  FileText,
  HandCoins,
  LayoutDashboard,
  LayoutList,
  Menu,
  PanelLeft,
  ReceiptText,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import type { Tour } from "nextstepjs";
import type { Role } from "@/lib/domain/types";

export const ONBOARDING_DESKTOP_QUERY = "(min-width: 1024px)";

export const ONBOARDING_TOUR_IDS = {
  bendahara: {
    desktop: "onboarding-bendahara-desktop",
    mobile: "onboarding-bendahara-mobile",
  },
  ketua_rt: {
    desktop: "onboarding-ketua-rt-desktop",
    mobile: "onboarding-ketua-rt-mobile",
  },
} as const;

export type OnboardingTourId =
  (typeof ONBOARDING_TOUR_IDS)[Role][keyof (typeof ONBOARDING_TOUR_IDS)[Role]];

const ALL_TOUR_IDS: readonly string[] = [
  ONBOARDING_TOUR_IDS.bendahara.desktop,
  ONBOARDING_TOUR_IDS.bendahara.mobile,
  ONBOARDING_TOUR_IDS.ketua_rt.desktop,
  ONBOARDING_TOUR_IDS.ketua_rt.mobile,
];

export function isOnboardingTourId(
  tourName: string | null | undefined,
): tourName is OnboardingTourId {
  return typeof tourName === "string" && ALL_TOUR_IDS.includes(tourName);
}

export function onboardingTourId(
  role: Role,
  isDesktop: boolean,
): OnboardingTourId {
  return isDesktop
    ? ONBOARDING_TOUR_IDS[role].desktop
    : ONBOARDING_TOUR_IDS[role].mobile;
}

const POINTER_PADDING = 8;
const POINTER_RADIUS = 4;
// Extra clearance so the 8px spotlight ring above a target is never clipped
// at the top edge of the viewport.
const SCROLL_OFFSET = 12;

function stepIcon(Icon: LucideIcon) {
  return <Icon className="size-5" aria-hidden="true" />;
}

interface StepCopy {
  title: string;
  content: string;
  icon: LucideIcon;
}

function buildSteps(
  role: Role,
  isDesktop: boolean,
): Tour["steps"] {
  const bendahara = role === "bendahara";

  const welcome: StepCopy = bendahara
    ? {
        icon: Sparkles,
        title: "Selamat datang di Kas RT 31",
        content:
          "Aplikasi ini membantu Bendahara mencatat uang masuk dan keluar, menerima iuran, dan menyiapkan laporan RT. Sebagai Bendahara, Anda dapat mencatat dan mengubah data transaksi serta iuran.",
      }
    : {
        icon: Sparkles,
        title: "Selamat datang di Kas RT 31",
        content:
          "Aplikasi ini membantu memantau kas, iuran, dan laporan RT. Sebagai Ketua RT, tampilan Anda hanya-baca: Anda dapat melihat data dan mengunduh laporan tanpa mengubah catatan.",
      };

  const navigation: StepCopy = isDesktop
    ? {
        icon: PanelLeft,
        title: "Navigasi aplikasi",
        content:
          "Di sidebar ada semua grup menu: Ringkasan, Kas (Transaksi, Transfer, Buku Kas), Iuran (Iuran, Tunggakan, Tarif, Iuran Warga yang membuka tab baru), Laporan, dan Data (KK).",
      }
    : {
        icon: Menu,
        title: "Navigasi aplikasi",
        content:
          "Tombol menu ini membuka semua halaman yang sama: Ringkasan, Kas (Transaksi, Transfer, Buku Kas), Iuran (Iuran, Tunggakan, Tarif, Iuran Warga yang membuka tab baru), Laporan, dan Data (KK).",
      };

  const summary: StepCopy = {
    icon: LayoutDashboard,
    title: "Ringkasan",
    content:
      "Halaman ini menampilkan kartu total saldo, iuran bulan ini, tunggakan, dan KK aktif, serta saldo per buku dan transaksi terbaru. Kedua peran dapat membaca angka di sini.",
  };

  const transactions: StepCopy = bendahara
    ? {
        icon: LayoutList,
        title: "Transaksi",
        content:
          "Di sini terlihat daftar transaksi per buku. Tombol Catat transaksi di kanan atas dipakai untuk mencatat uang masuk atau keluar, dan filter buku memilih buku kas yang ditampilkan.",
      }
    : {
        icon: LayoutList,
        title: "Transaksi",
        content:
          "Di sini Anda melihat daftar transaksi per buku beserta saldonya. Tampilan Ketua RT hanya-baca: tidak ada tombol pencatatan, jadi data tidak berubah dari akun ini.",
      };

  const dues: StepCopy = bendahara
    ? {
        icon: HandCoins,
        title: "Iuran",
        content:
          "Halaman Iuran dipakai untuk menerima iuran. Tombol Terima iuran membuka pilihan KK dan periode, lalu kuitansi dibuat otomatis.",
      }
    : {
        icon: ReceiptText,
        title: "Iuran",
        content:
          "Di sini tersedia daftar kuitansi iuran dan pencarian untuk memeriksa pembayaran warga. Sebagai Ketua RT, Anda hanya membaca dan tidak memiliki tombol penerimaan.",
      };

  const arrears: StepCopy = bendahara
    ? {
        icon: CalendarX2,
        title: "Tunggakan",
        content:
          "Gunakan halaman ini untuk melihat daftar KK menunggak dan matriks bayar per bulan. Hanya periode yang sudah lewat yang dihitung, mengikuti batas pencatatan.",
      }
    : {
        icon: CalendarX2,
        title: "Tunggakan",
        content:
          "Pantau daftar KK menunggak dan matriks bayar per bulan di sini. Hanya periode yang sudah lewat yang dihitung, mengikuti batas pencatatan.",
      };

  const reports: StepCopy = {
    icon: FileText,
    title: "Laporan",
    content:
      "Halaman Laporan punya empat tab: Buku Kas, Rekap Iuran Bulanan, Tunggakan, dan Konsolidasi, dengan filter Periode Laporan global. Tombol Unduh PDF tersedia untuk Bendahara dan Ketua RT.",
  };

  const closing: StepCopy = bendahara
    ? {
        icon: CircleCheckBig,
        title: "Tur selesai",
        content:
          "Anda dapat memutar ulang tur ini kapan saja lewat tombol Panduan di sidebar atau menu HP. Tekan Selesai untuk mulai bekerja dari Ringkasan.",
      }
    : {
        icon: CircleCheckBig,
        title: "Tur selesai",
        content:
          "Anda dapat memutar ulang tur ini kapan saja lewat tombol Panduan di sidebar atau menu HP. Tekan Selesai untuk mulai memantau dari Ringkasan.",
      };

  return [
    {
      icon: stepIcon(welcome.icon),
      title: welcome.title,
      content: welcome.content,
      showSkip: true,
      pointerPadding: POINTER_PADDING,
      pointerRadius: POINTER_RADIUS,
    },
    {
      icon: stepIcon(navigation.icon),
      title: navigation.title,
      content: navigation.content,
      selector: isDesktop ? "#tour-sidebar-nav" : "#tour-menu-button",
      side: isDesktop ? "right" : "bottom-right",
      showSkip: true,
      disableInteraction: true,
      pointerPadding: POINTER_PADDING,
      pointerRadius: POINTER_RADIUS,
      scrollOffset: SCROLL_OFFSET,
      nextRoute: "/",
    },
    {
      icon: stepIcon(summary.icon),
      title: summary.title,
      content: summary.content,
      selector: "#tour-ringkasan-header",
      side: "bottom",
      showSkip: true,
      disableInteraction: true,
      pointerPadding: POINTER_PADDING,
      pointerRadius: POINTER_RADIUS,
      scrollOffset: SCROLL_OFFSET,
      nextRoute: "/transaksi",
    },
    {
      icon: stepIcon(transactions.icon),
      title: transactions.title,
      content: transactions.content,
      selector: "#tour-transaksi-header",
      side: "bottom",
      showSkip: true,
      disableInteraction: true,
      pointerPadding: POINTER_PADDING,
      pointerRadius: POINTER_RADIUS,
      scrollOffset: SCROLL_OFFSET,
      prevRoute: "/",
      nextRoute: "/iuran",
    },
    {
      icon: stepIcon(dues.icon),
      title: dues.title,
      content: dues.content,
      selector: "#tour-iuran-header",
      side: "bottom",
      showSkip: true,
      disableInteraction: true,
      pointerPadding: POINTER_PADDING,
      pointerRadius: POINTER_RADIUS,
      scrollOffset: SCROLL_OFFSET,
      prevRoute: "/transaksi",
      nextRoute: "/tunggakan",
    },
    {
      icon: stepIcon(arrears.icon),
      title: arrears.title,
      content: arrears.content,
      selector: "#tour-tunggakan-header",
      side: "bottom",
      showSkip: true,
      disableInteraction: true,
      pointerPadding: POINTER_PADDING,
      pointerRadius: POINTER_RADIUS,
      scrollOffset: SCROLL_OFFSET,
      prevRoute: "/iuran",
      nextRoute: "/laporan",
    },
    {
      icon: stepIcon(reports.icon),
      title: reports.title,
      content: reports.content,
      selector: "#tour-laporan-header",
      side: "bottom",
      showSkip: true,
      disableInteraction: true,
      pointerPadding: POINTER_PADDING,
      pointerRadius: POINTER_RADIUS,
      scrollOffset: SCROLL_OFFSET,
      prevRoute: "/tunggakan",
      nextRoute: "/",
    },
    {
      icon: stepIcon(closing.icon),
      title: closing.title,
      content: closing.content,
      showSkip: false,
      pointerPadding: POINTER_PADDING,
      pointerRadius: POINTER_RADIUS,
      prevRoute: "/laporan",
    },
  ];
}

export const ONBOARDING_TOURS: Tour[] = [
  {
    tour: ONBOARDING_TOUR_IDS.bendahara.desktop,
    steps: buildSteps("bendahara", true),
  },
  {
    tour: ONBOARDING_TOUR_IDS.bendahara.mobile,
    steps: buildSteps("bendahara", false),
  },
  {
    tour: ONBOARDING_TOUR_IDS.ketua_rt.desktop,
    steps: buildSteps("ketua_rt", true),
  },
  {
    tour: ONBOARDING_TOUR_IDS.ketua_rt.mobile,
    steps: buildSteps("ketua_rt", false),
  },
];

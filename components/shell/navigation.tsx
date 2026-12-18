import {
  ArrowLeftRight,
  BookOpen,
  CalendarX2,
  FileText,
  LayoutDashboard,
  LayoutList,
  Percent,
  ReceiptText,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Opens the public page in a new tab (ADR 0025). */
  newTab?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Sidebar sections (ADR 0018): the order follows the treasurer's daily work. */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Ringkasan",
    items: [{ href: "/", label: "Ringkasan", icon: LayoutDashboard }],
  },
  {
    label: "Kas",
    items: [
      { href: "/transaksi", label: "Transaksi", icon: LayoutList },
      { href: "/transfer", label: "Transfer", icon: ArrowLeftRight },
      { href: "/buku", label: "Buku Kas", icon: BookOpen },
    ],
  },
  {
    label: "Iuran",
    items: [
      { href: "/iuran", label: "Iuran", icon: ReceiptText },
      { href: "/tunggakan", label: "Tunggakan", icon: CalendarX2 },
      { href: "/tarif", label: "Tarif", icon: Percent },
      {
        href: "/iuran-warga",
        label: "Iuran Warga",
        icon: Users,
        newTab: true,
      },
    ],
  },
  {
    label: "Laporan",
    items: [{ href: "/laporan", label: "Laporan", icon: FileText }],
  },
  {
    label: "Data",
    items: [{ href: "/kk", label: "KK", icon: UsersRound }],
  },
];

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

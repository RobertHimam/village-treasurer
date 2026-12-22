"use client";

import * as Dialog from "@radix-ui/react-dialog";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  FileText,
  LayoutDashboard,
  LayoutList,
  Menu,
  ReceiptText,
  X,
} from "lucide-react";
import { SidebarBrand, SidebarNav } from "@/components/shell/sidebar-nav";
import { SidebarFooter } from "@/components/shell/sidebar-footer";
import { isActivePath } from "@/components/shell/navigation";
import type { Role } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

const BOTTOM_TABS = [
  { href: "/", label: "Ringkasan", icon: LayoutDashboard },
  { href: "/transaksi", label: "Transaksi", icon: LayoutList },
  { href: "/iuran", label: "Iuran", icon: ReceiptText },
  { href: "/laporan", label: "Laporan", icon: FileText },
] as const;

/**
 * Mobile navigation: app bar with the menu button and a left drawer, plus the
 * fixed bottom tab bar (Ringkasan, Transaksi, Iuran, Laporan, Menu). Built on
 * Radix Dialog so focus moves into the drawer, Tab stays inside it, Escape
 * closes it and focus returns to the menu button.
 */
export function MobileNav({
  email,
  role,
  roleLabel,
}: {
  email: string;
  role: Role;
  roleLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const menuActive =
    open || !BOTTOM_TABS.some((tab) => isActivePath(pathname, tab.href));

  return (
    <div className="lg:hidden print-hide">
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <div className="mobile-appbar sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line-soft bg-card px-4 py-2">
          <SidebarBrand />
          <Dialog.Trigger asChild>
            <button
              type="button"
              id="tour-menu-button"
              aria-label="Buka menu navigasi"
              className="inline-flex size-11 items-center justify-center rounded-xl border border-line bg-card text-ink transition-colors hover:bg-muted focus-visible:border-blue focus-visible:ring-[4px] focus-visible:ring-blue/15 focus-visible:outline-none"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
          </Dialog.Trigger>
        </div>

        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-[#0f172a]/45" />
          <Dialog.Content
            className="drawer-enter fixed inset-y-0 left-0 z-50 flex w-[18rem] max-w-[85vw] flex-col gap-3 rounded-r-2xl border-r border-line bg-card p-4 shadow-2xl focus:outline-none"
            aria-label="Menu navigasi"
          >
            <Dialog.Title className="sr-only">Menu navigasi</Dialog.Title>
            <Dialog.Description className="sr-only">
              Pilih halaman yang ingin dibuka, lalu panel ini menutup sendiri.
            </Dialog.Description>

            <div className="flex items-start justify-between gap-2">
              <SidebarBrand />
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Tutup menu"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:border-blue focus-visible:ring-[4px] focus-visible:ring-blue/15 focus-visible:outline-none"
                >
                  <X className="size-5" aria-hidden="true" />
                </button>
              </Dialog.Close>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              <SidebarNav
                id="tour-drawer-nav"
                onNavigate={() => setOpen(false)}
              />
            </div>

            <SidebarFooter
              email={email}
              role={role}
              roleLabel={roleLabel}
              onNavigate={() => setOpen(false)}
            />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <nav
        aria-label="Navigasi bawah"
        className="bottom-tabbar fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line-soft bg-card pb-[env(safe-area-inset-bottom)]"
      >
        {BOTTOM_TABS.map((tab) => {
          const active = isActivePath(pathname, tab.href);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors",
                active ? "text-blue" : "text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "flex size-7 items-center justify-center rounded-full",
                  active && "bg-blue-soft",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </span>
              {tab.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Buka menu navigasi"
          className={cn(
            "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors",
            menuActive ? "text-blue" : "text-muted-foreground",
          )}
        >
          <span
            className={cn(
              "flex size-7 items-center justify-center rounded-full",
              menuActive && "bg-blue-soft",
            )}
          >
            <Menu className="size-4" aria-hidden="true" />
          </span>
          Menu
        </button>
      </nav>
    </div>
  );
}

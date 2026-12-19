"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { SidebarBrand, SidebarNav } from "@/components/shell/sidebar-nav";
import { SidebarFooter } from "@/components/shell/sidebar-footer";
import type { Role } from "@/lib/domain/types";

/**
 * Mobile navigation: app bar with a menu button that opens a left drawer.
 * Built on Radix Dialog so focus moves into the drawer, Tab stays inside it,
 * Escape closes it and focus returns to the menu button (same behaviour as the
 * write sheet).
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

  return (
    <div className="lg:hidden">
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <div className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-2">
          <SidebarBrand />
          <Dialog.Trigger asChild>
            <button
              type="button"
              id="tour-menu-button"
              aria-label="Buka menu navigasi"
              className="inline-flex size-11 items-center justify-center rounded-md border border-input text-foreground transition-colors hover:bg-muted"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
          </Dialog.Trigger>
        </div>

        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-foreground/40" />
          <Dialog.Content
            className="fixed inset-y-0 left-0 z-50 flex w-[17rem] max-w-[85vw] flex-col gap-3 border-r border-border bg-card p-3 focus:outline-none"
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
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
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
    </div>
  );
}

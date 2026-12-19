"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wallet } from "lucide-react";
import { isActivePath, NAV_GROUPS } from "@/components/shell/navigation";
import { cn } from "@/lib/utils";

/** Brand block shared by the desktop sidebar and the mobile drawer. */
export function SidebarBrand() {
  return (
    <Link
      href="/"
      className="flex items-center gap-3 rounded-md px-2 py-2"
      aria-label="Kas RT 31 — Ringkasan"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <Wallet className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm leading-tight font-semibold tracking-tight">
          Kas RT 31
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          RW 06 · Perum Surya Residence
        </span>
      </span>
    </Link>
  );
}

export function SidebarNav({
  onNavigate,
  id,
}: {
  onNavigate?: () => void;
  id?: string;
}) {
  const pathname = usePathname();

  return (
    <nav id={id} aria-label="Navigasi utama" className="flex flex-col gap-4">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="space-y-1">
          <p className="px-3 text-[0.6875rem] font-semibold tracking-wider text-muted-foreground uppercase">
            {group.label}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = !item.newTab && isActivePath(pathname, item.href);
              const Icon = item.icon;
              const className = cn(
                "flex min-h-11 items-center gap-3 rounded-md border-l-2 px-3 text-sm font-medium transition-colors",
                active
                  ? "border-l-primary bg-muted text-primary"
                  : "border-l-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              );
              const content = (
                <>
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </>
              );
              return (
                <li key={item.href}>
                  {item.newTab ? (
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={onNavigate}
                      className={className}
                    >
                      {content}
                      <span className="sr-only"> (tab baru)</span>
                    </a>
                  ) : (
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={className}
                    >
                      {content}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

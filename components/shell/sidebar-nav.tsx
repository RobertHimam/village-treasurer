"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Wallet } from "lucide-react";
import { isActivePath, NAV_GROUPS } from "@/components/shell/navigation";
import { cn } from "@/lib/utils";

/** Brand block shared by the desktop sidebar and the mobile drawer. */
export function SidebarBrand() {
  return (
    <Link
      href="/"
      className="flex items-center gap-3 rounded-lg px-1 py-1"
      aria-label="Kas RT 31 — Ringkasan"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-navy text-white">
        <Wallet className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[15px] leading-tight font-bold tracking-tight text-ink">
          Kas RT 31
        </span>
        <span className="block truncate text-[11px] text-muted-foreground">
          RW 06 · Surya Residence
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
    <nav id={id} aria-label="Navigasi utama" className="flex flex-col gap-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="space-y-1">
          <p className="px-3 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
            {group.label}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = !item.newTab && isActivePath(pathname, item.href);
              const Icon = item.icon;
              const className = cn(
                "flex min-h-11 items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition-colors",
                active
                  ? "bg-blue-soft text-blue font-semibold"
                  : "text-ink-soft hover:bg-muted hover:text-foreground",
              );
              const content = (
                <>
                  <Icon
                    className={cn(
                      "size-4 shrink-0",
                      active ? "text-blue" : "text-muted-foreground",
                    )}
                    aria-hidden="true"
                  />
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
                      <ArrowUpRight
                        className="ml-auto size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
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

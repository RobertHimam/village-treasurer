import Link from "next/link";
import { cn } from "@/lib/utils";

export interface SegmentOption {
  href: string;
  label: string;
}

/**
 * Link-based segmented control: the selected option is part of the URL, so it
 * survives a reload and can be shared (ADR 0018). Used for the book picker,
 * the arrears year and the Daftar/Matriks view.
 */
export function Segmented({
  label,
  options,
  current,
  className,
}: {
  label: string;
  options: SegmentOption[];
  current: string;
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "inline-flex flex-wrap gap-1 rounded-md border border-border bg-muted/60 p-1",
        className,
      )}
    >
      {options.map((option) => {
        const active = option.href === current;
        return (
          <Link
            key={option.href}
            href={option.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center rounded-sm px-3 text-sm font-medium transition-colors",
              active
                ? "bg-card text-primary shadow-none ring-1 ring-border"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </Link>
        );
      })}
    </nav>
  );
}

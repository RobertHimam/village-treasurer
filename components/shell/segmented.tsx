import Link from "next/link";
import { cn } from "@/lib/utils";

export interface SegmentOption {
  href: string;
  label: string;
  mobileLabel?: string;
}

/**
 * Link-based segmented control: the selected option is part of the URL, so it
 * survives a reload and can be shared. Used for book tabs, years and views.
 */
export function Segmented({
  label,
  options,
  current,
  className,
  mobileGrid = false,
}: {
  label: string;
  options: SegmentOption[];
  current: string;
  className?: string;
  /** 2-column grid on phones (keeps 44px targets), inline row from sm up. */
  mobileGrid?: boolean;
}) {
  return (
    <nav
      aria-label={label}
      className={cn(
        mobileGrid
          ? "grid w-full grid-cols-2 gap-1 rounded-xl border border-line-soft bg-muted/70 p-1 sm:inline-flex sm:w-auto sm:flex-wrap"
          : "inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-line-soft bg-muted/70 p-1",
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
              "flex min-h-11 items-center justify-center rounded-lg px-3 text-[13px] font-medium transition-colors focus-visible:border-blue focus-visible:ring-[4px] focus-visible:ring-blue/15 focus-visible:outline-none",
              active
                ? "bg-card text-blue font-semibold shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.mobileLabel ? (
              <>
                <span className="hidden sm:inline">{option.label}</span>
                <span className="sm:hidden">{option.mobileLabel}</span>
              </>
            ) : (
              option.label
            )}
          </Link>
        );
      })}
    </nav>
  );
}

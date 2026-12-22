import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Desktop top bar: today's date (WIB) on the left and a real status chip on
 * the right. No bell icon: the app has no notification feature.
 */
export function Topbar({
  dateLabel,
  demo,
}: {
  dateLabel: string;
  demo: boolean;
}) {
  return (
    <header
      data-topbar
      className="hidden h-14 shrink-0 items-center justify-between border-b border-line-soft bg-card px-6 lg:flex print-hide"
    >
      <p className="flex items-center gap-2 text-[12px] font-medium text-muted-foreground">
        <CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />
        <span className="tabular-nums">{dateLabel}</span>
      </p>
      <span
        data-status-chip={demo ? "demo" : "production"}
        className={cn(
          "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-semibold",
          demo
            ? "border-amber/20 bg-amber-soft text-amber"
            : "border-emerald/20 bg-emerald-soft text-emerald",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 rounded-full",
            demo ? "bg-amber" : "bg-emerald",
          )}
        />
        {demo ? "Mode demo" : "Tersinkron dengan spreadsheet"}
      </span>
    </header>
  );
}

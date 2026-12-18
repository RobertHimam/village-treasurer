import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Compact KPI row used under a page header (ADR 0018). */
export function KpiRow({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{children}</div>
  );
}

export function Kpi({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "danger" | "positive";
}) {
  return (
    <div className="rounded-md border border-border bg-card px-3 py-2.5">
      <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 text-base font-semibold tabular-nums sm:text-lg",
          tone === "danger" && "text-destructive",
          tone === "positive" && "text-emerald-700",
        )}
      >
        {value}
      </p>
      {hint ? (
        <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

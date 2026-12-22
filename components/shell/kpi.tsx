import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** KPI grid: 2×2 on phones, four columns from tablet up. */
export function KpiRow({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{children}</div>
  );
}

const TONE_STYLES: Record<
  string,
  { card: string; label: string; value: string; hint: string; icon: string }
> = {
  default: {
    card: "border-line/80 bg-card",
    label: "text-muted-foreground",
    value: "text-ink",
    hint: "text-muted-foreground",
    icon: "bg-blue-soft text-blue",
  },
  dark: {
    card: "border-navy bg-navy text-white shadow-none",
    label: "text-white/70",
    value: "text-white",
    hint: "text-white/60",
    icon: "bg-white/10 text-white",
  },
  danger: {
    card: "border-line/80 bg-card",
    label: "text-muted-foreground",
    value: "text-rose",
    hint: "text-muted-foreground",
    icon: "bg-rose-soft text-rose",
  },
  positive: {
    card: "border-line/80 bg-card",
    label: "text-muted-foreground",
    value: "text-emerald",
    hint: "text-muted-foreground",
    icon: "bg-emerald-soft text-emerald",
  },
  amber: {
    card: "border-line/80 bg-card",
    label: "text-muted-foreground",
    value: "text-amber",
    hint: "text-muted-foreground",
    icon: "bg-amber-soft text-amber",
  },
};

export function Kpi({
  label,
  value,
  hint,
  tone = "default",
  icon,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "danger" | "positive" | "dark" | "amber";
  icon?: ReactNode;
  className?: string;
}) {
  const styles = TONE_STYLES[tone] ?? TONE_STYLES.default;
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col rounded-2xl border px-3 py-3.5 shadow-card sm:px-3 sm:py-4 lg:px-4",
        styles.card,
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className={cn("text-[11px] font-semibold", styles.label)}>
          {label}
        </p>
        {icon ? (
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4",
              styles.icon,
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <p
        className={cn(
          "mt-1.5 text-[clamp(0.95rem,4.2vw,1.375rem)] leading-tight font-bold tracking-tight whitespace-nowrap tabular-nums sm:text-[0.9rem] lg:text-[1.375rem]",
          styles.value,
        )}
      >
        {value}
      </p>
      {hint ? (
        <p className={cn("mt-1 text-[11px] leading-snug", styles.hint)}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

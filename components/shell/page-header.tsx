import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * One page header per screen: title, one-line description and exactly one
 * primary action on the right (ADR 0018). The action is passed only for a
 * Bendahara; the Ketua RT view renders the same header without it.
 */
export function PageHeader({
  title,
  description,
  actions,
  className,
  id,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <header
      id={id}
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4",
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
    </header>
  );
}

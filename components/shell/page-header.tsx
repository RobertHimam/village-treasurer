import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * One page header per screen: title, one-line description and the primary
 * actions on the right. Still renders <header id="tour-..."> on every branch.
 */
export function PageHeader({
  title,
  description,
  mobileDescription,
  actions,
  className,
  id,
}: {
  title: string;
  description?: string;
  mobileDescription?: string;
  actions?: ReactNode;
  className?: string;
  id?: string;
}) {
  const mobileText = mobileDescription ?? description;
  return (
    <header
      id={id}
      className={cn(
        "flex flex-wrap items-start justify-between gap-3",
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="text-[1.375rem] leading-tight font-bold tracking-tight text-ink sm:text-[1.625rem]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 hidden max-w-2xl text-[13px] text-muted-foreground sm:block">
            {description}
          </p>
        ) : null}
        {mobileText ? (
          <p className="mt-1 max-w-2xl text-[12px] text-muted-foreground sm:hidden">
            {mobileText}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}

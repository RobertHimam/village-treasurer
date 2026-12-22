import * as React from "react";
import { cn } from "@/lib/utils";

function Select({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="select"
      className={cn(
        "select-control flex h-11 w-full min-w-0 appearance-none rounded-lg border border-line bg-card px-3 py-1 text-sm text-ink transition-colors focus-visible:border-blue focus-visible:ring-[4px] focus-visible:ring-blue/15 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
        "aria-invalid:border-rose aria-invalid:ring-rose/15",
        className,
      )}
      {...props}
    />
  );
}

export { Select };

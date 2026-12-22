import * as React from "react";
import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-11 w-full min-w-0 rounded-lg border border-line bg-card px-3 py-1 text-sm text-ink transition-colors placeholder:text-muted-foreground selection:bg-blue selection:text-white file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        "focus-visible:border-blue focus-visible:ring-[4px] focus-visible:ring-blue/15 focus-visible:outline-none",
        "aria-invalid:border-rose aria-invalid:ring-rose/15",
        className,
      )}
      {...props}
    />
  );
}

export { Input };

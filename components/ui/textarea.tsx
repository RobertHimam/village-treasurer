import * as React from "react";
import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex min-h-20 w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-ink transition-colors placeholder:text-muted-foreground focus-visible:border-blue focus-visible:ring-[4px] focus-visible:ring-blue/15 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
        "aria-invalid:border-rose aria-invalid:ring-rose/15",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };

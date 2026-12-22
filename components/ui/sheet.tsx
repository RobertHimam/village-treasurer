"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Slide-over panel used for every write form. Right side on desktop, bottom
 * sheet on phones. Built on Radix Dialog: focus is trapped, Escape closes it,
 * and the overlay click is handled for us.
 */
const Sheet = Dialog.Root;
const SheetTrigger = Dialog.Trigger;
const SheetClose = Dialog.Close;
const SheetPortal = Dialog.Portal;

function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof Dialog.Overlay>) {
  return (
    <Dialog.Overlay
      data-slot="sheet-overlay"
      className={cn("fixed inset-0 z-50 bg-[#0f172a]/45", className)}
      {...props}
    />
  );
}

function SheetContent({
  className,
  children,
  side = "right",
  ...props
}: React.ComponentProps<typeof Dialog.Content> & {
  side?: "right" | "left";
}) {
  return (
    <SheetPortal>
      <SheetOverlay />
      <Dialog.Content
        data-slot="sheet-content"
        data-side={side}
        className={cn(
          "fixed z-50 flex flex-col gap-0 border-line bg-card focus:outline-none",
          // Phone: bottom sheet with rounded top corners and a small handle.
          "inset-x-0 bottom-0 top-auto max-h-[92dvh] w-full rounded-t-3xl border-t shadow-card",
          // Desktop: ~520px panel on the chosen side.
          "sm:inset-y-0 sm:top-0 sm:bottom-0 sm:h-dvh sm:max-h-none sm:w-full sm:max-w-[520px] sm:rounded-none sm:shadow-2xl",
          side === "right"
            ? "sm:left-auto sm:right-0 sm:border-l"
            : "sm:left-0 sm:right-auto sm:border-r",
          className,
        )}
        {...props}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-line sm:hidden"
        />
        {children}
        <Dialog.Close
          aria-label="Tutup panel"
          className="absolute top-4 right-4 inline-flex size-11 items-center justify-center rounded-full border border-line bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:border-blue focus-visible:ring-[4px] focus-visible:ring-blue/15 focus-visible:outline-none"
        >
          <X className="size-5" aria-hidden="true" />
        </Dialog.Close>
      </Dialog.Content>
    </SheetPortal>
  );
}

function SheetHeader({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn(
        "flex flex-col gap-1 border-b border-line-soft px-5 py-5 pr-16 sm:px-6",
        className,
      )}
      {...props}
    />
  );
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof Dialog.Title>) {
  return (
    <Dialog.Title
      data-slot="sheet-title"
      className={cn(
        "text-lg leading-tight font-bold tracking-tight text-ink",
        className,
      )}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof Dialog.Description>) {
  return (
    <Dialog.Description
      data-slot="sheet-description"
      className={cn("text-[13px] leading-relaxed text-muted-foreground", className)}
      {...props}
    />
  );
}

function SheetBody({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-body"
      className={cn(
        "min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6",
        className,
      )}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetBody,
};

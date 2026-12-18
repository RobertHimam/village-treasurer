"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Plus, X } from "lucide-react";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import type { ActionState } from "@/lib/server/action-result";

interface WriteContextValue {
  close: () => void;
  reportSuccess: (message: string) => void;
  success: string | null;
  clearSuccess: () => void;
}

const WriteContext = createContext<WriteContextValue | null>(null);

/**
 * Page-level state for the write sheet (ADR 0018): one panel per page, the
 * trigger in the header, and a compact success banner above the list.
 *
 * Pages wrap the header, the panel, the banner and the list in this provider.
 */
export function WriteProvider({ children }: { children: ReactNode }) {
  const [success, setSuccess] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const deepLink = searchParams.get("aksi") === "baru";

  // ?aksi=baru opens the panel, e.g. from the dashboard CTA.
  useEffect(() => {
    if (deepLink) setOpen(true);
  }, [deepLink]);

  const value = useMemo<WriteContextValue>(
    () => ({
      close: () => {
        setOpen(false);
        if (searchParams.get("aksi")) {
          router.replace(pathname, { scroll: false });
        }
      },
      reportSuccess: (message: string) => {
        setSuccess(message);
        setOpen(false);
        if (searchParams.get("aksi")) {
          router.replace(pathname, { scroll: false });
        }
      },
      success,
      clearSuccess: () => setSuccess(null),
    }),
    [pathname, router, searchParams, success],
  );

  return (
    <WriteContext.Provider value={value}>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (next) setOpen(true);
          else value.close();
        }}
      >
        {children}
      </Sheet>
    </WriteContext.Provider>
  );
}

/** Header button that opens the panel. */
export function WriteTrigger({ label }: { label: string }) {
  return (
    <SheetTrigger asChild>
      <Button className="min-h-11">
        <Plus aria-hidden="true" />
        {label}
      </Button>
    </SheetTrigger>
  );
}

/** The slide-over panel itself; renders nothing until the trigger is pressed. */
export function WritePanel({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <SheetContent>
      <SheetHeader>
        <SheetTitle>{title}</SheetTitle>
        {description ? <SheetDescription>{description}</SheetDescription> : null}
      </SheetHeader>
      <SheetBody>{children}</SheetBody>
    </SheetContent>
  );
}

/** Compact success banner shown above the list after a save. */
export function WriteBanner() {
  const context = useContext(WriteContext);
  if (!context?.success) return null;

  return (
    <div
      role="status"
      className="flex items-start justify-between gap-3 rounded-md border border-emerald-600/30 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
    >
      <p className="flex items-start gap-2">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{context.success}</span>
      </p>
      <button
        type="button"
        onClick={context.clearSuccess}
        aria-label="Tutup pesan"
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-sm hover:bg-emerald-100"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * Close the panel and show the success banner when a form action succeeds.
 * Called by every form rendered inside the panel.
 */
export function useWriteSuccess(state: ActionState) {
  const context = useContext(WriteContext);
  const handled = useRef<ActionState | null>(null);

  useEffect(() => {
    if (state.status !== "success" || !state.message) return;
    if (handled.current === state) return;
    handled.current = state;
    context?.reportSuccess(state.message);
  }, [state, context]);
}

/** Close the panel (e.g. after a "Batal" button). */
export function useWriteClose() {
  const context = useContext(WriteContext);
  return context?.close ?? (() => {});
}

export { SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle };

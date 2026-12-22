"use client";

import {
  createContext,
  useCallback,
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
import {
  activeWriteSuccess,
  latestMutationFeedback,
  makeWriteSuccessEntry,
  shouldClearSuccessForAction,
  shouldResetWriteSuccess,
  type MutationFeedbackPair,
  type WriteSuccessEntry,
} from "@/lib/form-feedback";
import { hrefWithoutAksi } from "@/lib/navigation";

interface WriteContextValue {
  close: () => void;
  reportSuccess: (message: string) => void;
  success: string | null;
  clearSuccess: () => void;
  /** Bumped on every save or context switch so list feedback can reset. */
  resetSignal: number;
}

const WriteContext = createContext<WriteContextValue | null>(null);

/**
 * Page-level state for the write sheet: one panel per page, the trigger in the
 * header, and a compact success banner above the list.
 */
export function WriteProvider({
  children,
  resetKey,
}: {
  children: ReactNode;
  /** Changes when the page context changes (selected book tab or KK filter). */
  resetKey?: string;
}) {
  const [successEntry, setSuccessEntry] = useState<WriteSuccessEntry | null>(
    null,
  );
  const [resetSignal, setResetSignal] = useState(0);
  const [trackedKey, setTrackedKey] = useState(resetKey);
  const [open, setOpen] = useState(false);

  // Drop the old banner synchronously when the context changes so switching a
  // book tab never leaves "Saldo buku ..." from the previous book on screen.
  if (trackedKey !== resetKey) {
    setTrackedKey(resetKey);
    if (shouldResetWriteSuccess(successEntry, resetKey)) {
      setSuccessEntry(null);
    }
    setResetSignal((value) => value + 1);
  }
  const success = activeWriteSuccess(successEntry, resetKey);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const deepLink = searchParams.get("aksi") === "baru";

  // ?aksi=baru opens the panel, e.g. from the dashboard CTA.
  useEffect(() => {
    if (deepLink) setOpen(true);
  }, [deepLink]);

  const clearSuccess = useCallback(() => setSuccessEntry(null), []);
  const close = useCallback(() => {
    setOpen(false);
    if (searchParams.get("aksi")) {
      router.replace(hrefWithoutAksi(pathname, searchParams.toString()), {
        scroll: false,
      });
    }
  }, [pathname, router, searchParams]);
  const reportSuccess = useCallback(
    (message: string) => {
      setSuccessEntry(makeWriteSuccessEntry(message, resetKey));
      setResetSignal((value) => value + 1);
      setOpen(false);
      if (searchParams.get("aksi")) {
        router.replace(hrefWithoutAksi(pathname, searchParams.toString()), {
          scroll: false,
        });
      }
    },
    [pathname, resetKey, router, searchParams],
  );
  const value = useMemo<WriteContextValue>(
    () => ({ close, reportSuccess, success, clearSuccess, resetSignal }),
    [close, reportSuccess, success, clearSuccess, resetSignal],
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
export function WriteTrigger({
  label,
  mobileLabel,
}: {
  label: string;
  mobileLabel?: string;
}) {
  return (
    <SheetTrigger asChild>
      <Button className="min-h-11">
        <Plus aria-hidden="true" />
        <span className={mobileLabel ? "hidden sm:inline" : undefined}>{label}</span>
        {mobileLabel ? <span className="sm:hidden">{mobileLabel}</span> : null}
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
      className="flex items-start justify-between gap-3 rounded-xl border border-emerald/20 bg-emerald-soft px-3 py-2 text-[13px] text-emerald"
    >
      <p className="flex items-start gap-2">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{context.success}</span>
      </p>
      <button
        type="button"
        onClick={context.clearSuccess}
        aria-label="Tutup pesan"
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-emerald/10"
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

/**
 * Returns the most recent edit/delete action state for a list or row, so only
 * one mutation message is shown (never two success messages side by side).
 */
export function useLatestMutationFeedback(
  updateState: ActionState,
  deleteState: ActionState,
): ActionState | null {
  const [tracked, setTracked] = useState<MutationFeedbackPair>(() => ({
    update: updateState,
    delete: deleteState,
    latest: null,
  }));
  if (tracked.update !== updateState || tracked.delete !== deleteState) {
    setTracked(
      latestMutationFeedback(tracked, {
        update: updateState,
        delete: deleteState,
      }),
    );
  }
  return tracked.latest;
}

/** Changes on every save/context switch so old mutation messages can reset. */
export function useWriteResetSignal() {
  const context = useContext(WriteContext);
  return context?.resetSignal ?? 0;
}

/** Returns the stable clear callback for mutations that unmount on success. */
export function useWriteClearSuccess() {
  const context = useContext(WriteContext);
  return context?.clearSuccess ?? noop;
}

const noop = () => {};

/**
 * Clear the old save banner whenever another mutation (edit/delete/recovery)
 * succeeds, so a stale "Saldo sekarang ..." message never outlives the data it
 * described. The save flow itself keeps its banner.
 */
export function useClearWriteSuccess(state: ActionState) {
  const context = useContext(WriteContext);
  const clearSuccess = context?.clearSuccess;
  const handled = useRef<ActionState | null>(null);

  useEffect(() => {
    if (!shouldClearSuccessForAction(state, handled.current)) return;
    handled.current = state;
    clearSuccess?.();
  }, [state, clearSuccess]);
}

/** Close the panel (e.g. after a "Batal" button). */
export function useWriteClose() {
  const context = useContext(WriteContext);
  return context?.close ?? (() => {});
}

export { SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle };

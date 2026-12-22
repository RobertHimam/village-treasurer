/**
 * Focus helpers for the onboarding tour (ADR 0043): remember the Panduan
 * trigger so closing the tour returns focus to it, and compute Tab/Shift+Tab
 * cycling inside the tour card.
 */

export interface TourFocusTarget {
  focus(options?: { preventScroll?: boolean }): void;
  isConnected?: boolean;
  getClientRects?: () => { length: number };
}

let lastTourTrigger: TourFocusTarget | null = null;

export function rememberTourTrigger(
  target: TourFocusTarget | null | undefined,
): void {
  lastTourTrigger = target ?? null;
}

export function takeTourTrigger(): TourFocusTarget | null {
  const target = lastTourTrigger;
  lastTourTrigger = null;
  return target;
}

function isUsableFocusTarget(
  target: TourFocusTarget | null | undefined,
): target is TourFocusTarget {
  return (
    !!target &&
    target.isConnected !== false &&
    typeof target.focus === "function"
  );
}

/** A target is visible when it still has rendered boxes (not hidden by CSS). */
export function isVisibleFocusTarget(
  target: TourFocusTarget | null | undefined,
): target is TourFocusTarget {
  if (!isUsableFocusTarget(target)) return false;
  if (typeof target.getClientRects === "function") {
    try {
      return target.getClientRects().length > 0;
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * Focuses the remembered trigger when it is still in the DOM and visible;
 * otherwise tries the optional visible fallback (the Panduan button on desktop
 * or the mobile menu button when no trigger was remembered). Never throws.
 */
export function restoreTourFocus(
  trigger: TourFocusTarget | null | undefined,
  fallback: TourFocusTarget | null | undefined = null,
): boolean {
  for (const target of [trigger, fallback]) {
    if (!isVisibleFocusTarget(target)) continue;
    try {
      target.focus({ preventScroll: true });
      return true;
    } catch {
      // Try the next candidate.
    }
  }
  return false;
}

/**
 * Returns the next focus index inside a closed loop of `count` controls.
 * `currentIndex` is -1 when focus is outside the list (or on its container).
 */
export function getTrapFocusIndex(
  currentIndex: number,
  count: number,
  shiftKey: boolean,
): number | null {
  if (count <= 0) return null;
  if (currentIndex < 0 || currentIndex >= count) {
    return shiftKey ? count - 1 : 0;
  }
  if (shiftKey) return currentIndex === 0 ? count - 1 : currentIndex - 1;
  return currentIndex === count - 1 ? 0 : currentIndex + 1;
}

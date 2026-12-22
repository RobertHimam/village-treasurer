import { describe, expect, it, vi } from "vitest";
import {
  autoStartOnce,
  canReplayTour,
  isDesktopViewport,
  markDoneForTour,
} from "@/lib/onboarding/controller";
import { clampCardShift } from "@/lib/onboarding/card-position";
import {
  getTrapFocusIndex,
  rememberTourTrigger,
  restoreTourFocus,
  takeTourTrigger,
  type TourFocusTarget,
} from "@/lib/onboarding/focus";
import {
  isOnboardingDone,
  onboardingStorageKey,
  type OnboardingStorage,
} from "@/lib/onboarding/storage";
import { onboardingTourId } from "@/components/onboarding/tours";

const BENDAHARA_DEMO = "d0000000-0000-4000-8000-000000000001";
const KETUA_DEMO = "d0000000-0000-4000-8000-000000000002";

function memoryStorage(): OnboardingStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function harness(options: {
  userId: string;
  role: "bendahara" | "ketua_rt";
  isDesktop: boolean | null;
  isDone: (userId: string) => boolean;
}) {
  const started: string[] = [];
  let startedForUserId: string | null = null;
  const run = (
    next: Partial<{
      userId: string;
      role: "bendahara" | "ketua_rt";
      isDesktop: boolean | null;
      isDone: (userId: string) => boolean;
    }> = {},
  ) => {
    startedForUserId = autoStartOnce({
      userId: next.userId ?? options.userId,
      role: next.role ?? options.role,
      isDesktop:
        "isDesktop" in next ? (next.isDesktop ?? null) : options.isDesktop,
      startedForUserId,
      isDone: next.isDone ?? options.isDone,
      start: (tourId) => started.push(tourId),
    });
  };
  return { run, started, marker: () => startedForUserId };
}

describe("onboarding auto-start orchestration (ADR 0040, 0044, 0046)", () => {
  it("starts once for a new account at the initial viewport", () => {
    const { run, started } = harness({
      userId: BENDAHARA_DEMO,
      role: "bendahara",
      isDesktop: true,
      isDone: () => false,
    });
    run();
    run();
    expect(started).toEqual(["onboarding-bendahara-desktop"]);
  });

  it("does not restart when the viewport changes across the 1024px breakpoint", () => {
    const { run, started } = harness({
      userId: BENDAHARA_DEMO,
      role: "bendahara",
      isDesktop: true,
      isDone: () => false,
    });
    run();
    expect(started).toEqual(["onboarding-bendahara-desktop"]);
    // Window shrinks to 800px, then 360px, then grows back to 1440px mid-tour.
    for (const isDesktop of [false, false, true]) {
      run({ isDesktop });
      expect(started).toEqual(["onboarding-bendahara-desktop"]);
    }
  });

  it("waits for the media query before auto-starting", () => {
    const { run, started, marker } = harness({
      userId: KETUA_DEMO,
      role: "ketua_rt",
      isDesktop: null,
      isDone: () => false,
    });
    run();
    expect(started).toEqual([]);
    expect(marker()).toBeNull();
    run({ isDesktop: false });
    expect(started).toEqual(["onboarding-ketua-rt-mobile"]);
  });

  it("is safe under React strict mode running the effect twice", () => {
    const { run, started } = harness({
      userId: BENDAHARA_DEMO,
      role: "bendahara",
      isDesktop: true,
      isDone: () => false,
    });
    run();
    run();
    run({ isDesktop: false });
    expect(started).toHaveLength(1);
  });

  it("skips accounts that already completed onboarding", () => {
    const isDone = vi.fn(() => true);
    const { run, started, marker } = harness({
      userId: BENDAHARA_DEMO,
      role: "bendahara",
      isDesktop: true,
      isDone,
    });
    run();
    run({ isDesktop: false });
    expect(started).toEqual([]);
    expect(marker()).toBe(BENDAHARA_DEMO);
    expect(isDone).toHaveBeenCalledTimes(1);
  });

  it("starts a new tour once when the demo role switch changes the account", () => {
    const storage = memoryStorage();
    markDoneForTour(KETUA_DEMO, "onboarding-ketua-rt-desktop", storage);
    const { run, started } = harness({
      userId: KETUA_DEMO,
      role: "ketua_rt",
      isDesktop: true,
      isDone: (userId) => isOnboardingDone(userId, storage),
    });
    run();
    expect(started).toEqual([]);

    // Switching to Bendahara in demo mode changes userId and starts once.
    run({ userId: BENDAHARA_DEMO, role: "bendahara", isDesktop: false });
    run({ userId: BENDAHARA_DEMO, role: "bendahara", isDesktop: true });
    expect(started).toEqual(["onboarding-bendahara-mobile"]);

    // Returning to the already-completed Ketua RT account does not start.
    run({ userId: KETUA_DEMO, role: "ketua_rt", isDesktop: true });
    expect(started).toHaveLength(1);
  });

  it("still starts once when localStorage throws", () => {
    const blocked: OnboardingStorage = {
      getItem() {
        throw new Error("storage blocked");
      },
      setItem() {
        throw new Error("quota exceeded");
      },
    };
    const { run, started } = harness({
      userId: BENDAHARA_DEMO,
      role: "bendahara",
      isDesktop: true,
      isDone: (userId) => isOnboardingDone(userId, blocked),
    });
    expect(() => {
      run();
      run({ isDesktop: false });
    }).not.toThrow();
    expect(started).toEqual(["onboarding-bendahara-desktop"]);
  });
});

describe("onboarding completion and replay helpers (ADR 0041, 0045)", () => {
  it("marks done only when the finished tour is an onboarding tour", () => {
    const storage = memoryStorage();
    for (const tourId of [
      "onboarding-bendahara-desktop",
      "onboarding-bendahara-mobile",
      "onboarding-ketua-rt-desktop",
      "onboarding-ketua-rt-mobile",
    ]) {
      expect(markDoneForTour(BENDAHARA_DEMO, tourId, storage)).toBe(true);
      expect(
        storage.data.get(onboardingStorageKey(BENDAHARA_DEMO)),
      ).toBe("done");
    }

    const other = memoryStorage();
    expect(markDoneForTour(KETUA_DEMO, "another-tour", other)).toBe(false);
    expect(markDoneForTour(KETUA_DEMO, null, other)).toBe(false);
    expect(markDoneForTour(KETUA_DEMO, undefined, other)).toBe(false);
    expect(other.data.size).toBe(0);
  });

  it("replaying via Panduan keeps the completed status and picks the current viewport", () => {
    const storage = memoryStorage();
    markDoneForTour(KETUA_DEMO, "onboarding-ketua-rt-desktop", storage);
    const before = new Map(storage.data);

    expect(
      canReplayTour({ isNextStepVisible: false, currentTour: null }),
    ).toBe(true);
    expect(
      canReplayTour({
        isNextStepVisible: true,
        currentTour: "onboarding-ketua-rt-mobile",
      }),
    ).toBe(false);
    expect(
      canReplayTour({
        isNextStepVisible: false,
        currentTour: "onboarding-ketua-rt-desktop",
      }),
    ).toBe(false);

    const replayDesktop = onboardingTourId("ketua_rt", true);
    const replayMobile = onboardingTourId("ketua_rt", false);
    expect(replayDesktop).toBe("onboarding-ketua-rt-desktop");
    expect(replayMobile).toBe("onboarding-ketua-rt-mobile");
    expect(storage.data).toEqual(before);
    expect(isOnboardingDone(KETUA_DEMO, storage)).toBe(true);
  });

  it("resolves the desktop viewport safely", () => {
    expect(isDesktopViewport((query) => ({ matches: query === "(min-width: 1024px)" }))).toBe(true);
    expect(isDesktopViewport(() => ({ matches: false }))).toBe(false);
    expect(isDesktopViewport(undefined)).toBe(true);
    expect(isDesktopViewport(null)).toBe(true);
    expect(
      isDesktopViewport(() => {
        throw new Error("matchMedia failed");
      }),
    ).toBe(true);
  });
});

describe("onboarding focus helpers", () => {
  function fakeTarget(connected = true, visible = true) {
    const focus = vi.fn();
    return {
      focus,
      isConnected: connected,
      getClientRects: () => ({ length: visible ? 1 : 0 }),
    } satisfies TourFocusTarget & { focus: ReturnType<typeof vi.fn> };
  }

  it("remembers and consumes the Panduan trigger", () => {
    const trigger = fakeTarget();
    rememberTourTrigger(trigger);
    expect(takeTourTrigger()).toBe(trigger);
    expect(takeTourTrigger()).toBeNull();
    rememberTourTrigger(null);
    expect(takeTourTrigger()).toBeNull();
  });

  it("restores focus to the connected trigger with preventScroll", () => {
    const trigger = fakeTarget(true);
    expect(restoreTourFocus(trigger, null)).toBe(true);
    expect(trigger.focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("falls back when the drawer trigger was unmounted", () => {
    const disconnected = fakeTarget(false);
    const fallback = fakeTarget(true);
    expect(restoreTourFocus(disconnected, fallback)).toBe(true);
    expect(disconnected.focus).not.toHaveBeenCalled();
    expect(fallback.focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("skips a hidden trigger after a resize and focuses the visible fallback", () => {
    const hiddenTrigger = fakeTarget(true, false);
    const visibleFallback = fakeTarget(true, true);
    expect(restoreTourFocus(hiddenTrigger, visibleFallback)).toBe(true);
    expect(hiddenTrigger.focus).not.toHaveBeenCalled();
    expect(visibleFallback.focus).toHaveBeenCalledWith({ preventScroll: true });

    const hiddenFallback = fakeTarget(true, false);
    expect(restoreTourFocus(hiddenTrigger, hiddenFallback)).toBe(false);
    expect(hiddenFallback.focus).not.toHaveBeenCalled();
  });

  it("never throws when no usable focus target exists", () => {
    expect(restoreTourFocus(null, null)).toBe(false);
    expect(restoreTourFocus(undefined, undefined)).toBe(false);

    const throwing = fakeTarget(true);
    throwing.focus.mockImplementation(() => {
      throw new Error("focus blocked");
    });
    const fallback = fakeTarget(true);
    expect(restoreTourFocus(throwing, fallback)).toBe(true);
    expect(fallback.focus).toHaveBeenCalledTimes(1);

    const allThrow = fakeTarget(true);
    allThrow.focus.mockImplementation(() => {
      throw new Error("focus blocked");
    });
    expect(() => restoreTourFocus(allThrow, null)).not.toThrow();
    expect(restoreTourFocus(allThrow, null)).toBe(false);
  });

  it("cycles Tab and Shift+Tab inside the card buttons", () => {
    expect(getTrapFocusIndex(0, 2, false)).toBe(1);
    expect(getTrapFocusIndex(1, 2, false)).toBe(0);
    expect(getTrapFocusIndex(0, 2, true)).toBe(1);
    expect(getTrapFocusIndex(1, 2, true)).toBe(0);

    expect(getTrapFocusIndex(0, 3, false)).toBe(1);
    expect(getTrapFocusIndex(1, 3, false)).toBe(2);
    expect(getTrapFocusIndex(2, 3, false)).toBe(0);
    expect(getTrapFocusIndex(2, 3, true)).toBe(1);
    expect(getTrapFocusIndex(0, 3, true)).toBe(2);

    // Focus currently outside the list enters at the proper edge.
    expect(getTrapFocusIndex(-1, 3, false)).toBe(0);
    expect(getTrapFocusIndex(-1, 3, true)).toBe(2);
    expect(getTrapFocusIndex(0, 0, false)).toBeNull();
  });

  it("clamps an off-screen card back inside the viewport after a breakpoint change", () => {
    expect(
      clampCardShift(
        { left: 29, right: 381, top: -129, bottom: 130 },
        { width: 800, height: 900 },
      ),
    ).toEqual({ dx: 0, dy: 137 });

    expect(
      clampCardShift(
        { left: 29, right: 365, top: -129, bottom: 130 },
        { width: 360, height: 800 },
      ),
    ).toEqual({ dx: -13, dy: 137 });

    expect(
      clampCardShift(
        { left: 40, right: 392, top: 100, bottom: 360 },
        { width: 800, height: 900 },
      ),
    ).toEqual({ dx: 0, dy: 0 });

    expect(
      clampCardShift(
        { left: 100, right: 436, top: 600, bottom: 860 },
        { width: 360, height: 800 },
      ),
    ).toEqual({ dx: -84, dy: -68 });
  });
});

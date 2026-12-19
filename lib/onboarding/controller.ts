import type { Role } from "@/lib/domain/types";
import {
  ONBOARDING_DESKTOP_QUERY,
  isOnboardingTourId,
  onboardingTourId,
  type OnboardingTourId,
} from "@/components/onboarding/tours";
import { markOnboardingDone, type OnboardingStorage } from "./storage";

/**
 * Pure orchestration helpers for the onboarding provider/help button
 * (ADR 0040, 0041, 0044, 0046). Kept free of React so the auto-start,
 * breakpoint and completion behaviour can be unit tested in Node.
 */

export interface AutoStartOptions {
  userId: string;
  role: Role;
  /** `null` until the media query has been resolved on the client. */
  isDesktop: boolean | null;
  /** The account the current mounted provider has already handled. */
  startedForUserId: string | null;
  isDone: (userId: string) => boolean;
  start: (tourId: OnboardingTourId) => void;
}

/**
 * Starts the tour at most once per account for the lifetime of the mounted
 * provider, regardless of later viewport/breakpoint changes. Returns the new
 * "started for user" marker.
 */
export function autoStartOnce({
  userId,
  role,
  isDesktop,
  startedForUserId,
  isDone,
  start,
}: AutoStartOptions): string | null {
  if (isDesktop === null) return startedForUserId;
  if (startedForUserId === userId) return startedForUserId;
  if (isDone(userId)) return userId;
  start(onboardingTourId(role, isDesktop));
  return userId;
}

/** Marks completion only for one of the four onboarding tours. */
export function markDoneForTour(
  userId: string,
  tourName: string | null | undefined,
  storage?: OnboardingStorage | null,
): boolean {
  if (!isOnboardingTourId(tourName)) return false;
  markOnboardingDone(userId, storage);
  return true;
}

/** Resolves the desktop breakpoint safely, defaulting to desktop. */
export function isDesktopViewport(
  matchMediaFn: ((query: string) => { matches: boolean }) | null | undefined,
): boolean {
  if (typeof matchMediaFn !== "function") return true;
  try {
    return matchMediaFn(ONBOARDING_DESKTOP_QUERY).matches;
  } catch {
    return true;
  }
}

/** Replay is ignored while any NextStep tour is visible or active. */
export function canReplayTour(state: {
  isNextStepVisible: boolean;
  currentTour: string | null;
}): boolean {
  return !state.isNextStepVisible && !state.currentTour;
}

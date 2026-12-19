/**
 * Onboarding completion storage (ADR 0041, 0046). Stored per account in
 * localStorage; the key never contains an email address. Every access is
 * guarded so a blocked or full storage never breaks the page.
 */

export const ONBOARDING_STORAGE_PREFIX = "kasrt.onboarding.v1:";
export const ONBOARDING_DONE = "done";

export interface OnboardingStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function onboardingStorageKey(userId: string): string {
  return `${ONBOARDING_STORAGE_PREFIX}${userId}`;
}

function resolveStorage(
  storage: OnboardingStorage | null | undefined,
): OnboardingStorage | null {
  if (storage !== undefined) return storage;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // localStorage can throw on access when disabled by the browser.
  }
  return null;
}

export function isOnboardingDone(
  userId: string,
  storage?: OnboardingStorage | null,
): boolean {
  try {
    const store = resolveStorage(storage);
    if (!store) return false;
    return store.getItem(onboardingStorageKey(userId)) === ONBOARDING_DONE;
  } catch {
    return false;
  }
}

export function markOnboardingDone(
  userId: string,
  storage?: OnboardingStorage | null,
): void {
  try {
    const store = resolveStorage(storage);
    if (!store) return;
    store.setItem(onboardingStorageKey(userId), ONBOARDING_DONE);
  } catch {
    // Without storage the tour still works; it just will not remember.
  }
}

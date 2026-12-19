import { describe, expect, it } from "vitest";
import {
  ONBOARDING_DONE,
  ONBOARDING_STORAGE_PREFIX,
  isOnboardingDone,
  markOnboardingDone,
  onboardingStorageKey,
  type OnboardingStorage,
} from "@/lib/onboarding/storage";

function memoryStorage(): OnboardingStorage & {
  data: Map<string, string>;
} {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

const BENDAHARA_DEMO = "d0000000-0000-4000-8000-000000000001";
const KETUA_DEMO = "d0000000-0000-4000-8000-000000000002";

describe("onboarding storage (ADR 0041, 0046)", () => {
  it("builds a versioned key per account without an email", () => {
    const key = onboardingStorageKey(BENDAHARA_DEMO);
    expect(key).toBe(`${ONBOARDING_STORAGE_PREFIX}${BENDAHARA_DEMO}`);
    expect(key).toBe(
      "kasrt.onboarding.v1:d0000000-0000-4000-8000-000000000001",
    );
    expect(key).not.toContain("@");
  });

  it("marks done and reads status independently per account", () => {
    const storage = memoryStorage();
    expect(isOnboardingDone(BENDAHARA_DEMO, storage)).toBe(false);

    markOnboardingDone(BENDAHARA_DEMO, storage);
    expect(isOnboardingDone(BENDAHARA_DEMO, storage)).toBe(true);
    expect(storage.data.get(onboardingStorageKey(BENDAHARA_DEMO))).toBe(
      ONBOARDING_DONE,
    );
    // Another account on the same browser still gets its own tour.
    expect(isOnboardingDone(KETUA_DEMO, storage)).toBe(false);

    markOnboardingDone(KETUA_DEMO, storage);
    expect(isOnboardingDone(KETUA_DEMO, storage)).toBe(true);
  });

  it("never throws when storage is unavailable or blocked", () => {
    expect(isOnboardingDone(BENDAHARA_DEMO, null)).toBe(false);
    expect(() => markOnboardingDone(BENDAHARA_DEMO, null)).not.toThrow();

    const blocked: OnboardingStorage = {
      getItem() {
        throw new Error("storage blocked");
      },
      setItem() {
        throw new Error("quota exceeded");
      },
    };
    expect(isOnboardingDone(BENDAHARA_DEMO, blocked)).toBe(false);
    expect(() => markOnboardingDone(BENDAHARA_DEMO, blocked)).not.toThrow();
  });

  it("treats an unknown stored value as not done", () => {
    const storage = memoryStorage();
    storage.setItem(onboardingStorageKey(BENDAHARA_DEMO), "something-else");
    expect(isOnboardingDone(BENDAHARA_DEMO, storage)).toBe(false);
  });

  it("falls back safely when no window storage exists in this runtime", () => {
    expect(isOnboardingDone(BENDAHARA_DEMO)).toBe(false);
    expect(() => markOnboardingDone(BENDAHARA_DEMO)).not.toThrow();
  });
});

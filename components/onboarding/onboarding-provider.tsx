"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useReducedMotion } from "motion/react";
import { NextStep, NextStepProvider, useNextStep } from "nextstepjs";
import type { Role } from "@/lib/domain/types";
import { isOnboardingDone } from "@/lib/onboarding/storage";
import { autoStartOnce, markDoneForTour } from "@/lib/onboarding/controller";
import {
  restoreTourFocus,
  takeTourTrigger,
  type TourFocusTarget,
} from "@/lib/onboarding/focus";
import {
  ONBOARDING_TOURS,
  ONBOARDING_DESKTOP_QUERY,
} from "./tours";
import { TourCard } from "./tour-card";

function useIsDesktop(): boolean | null {
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      setIsDesktop(true);
      return;
    }
    const query = window.matchMedia(ONBOARDING_DESKTOP_QUERY);
    const update = () => setIsDesktop(query.matches);
    update();
    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", update);
      return () => query.removeEventListener("change", update);
    }
    query.addListener(update);
    return () => query.removeListener(update);
  }, []);

  return isDesktop;
}

function visibleBox(element: HTMLElement | null): boolean {
  return Boolean(element && element.getClientRects().length > 0);
}

function onboardingFallback(): TourFocusTarget | null {
  if (typeof document === "undefined") return null;
  // Desktop: the visible Panduan button in the sidebar footer.
  const helps = document.querySelectorAll<HTMLElement>("[data-onboarding-help]");
  for (const help of helps) {
    if (visibleBox(help)) return help;
  }
  // Mobile: the visible menu button in the app bar.
  const menu = document.getElementById("tour-menu-button");
  if (menu instanceof HTMLElement && visibleBox(menu)) return menu;
  return null;
}

function OnboardingController({
  userId,
  role,
  children,
}: {
  userId: string;
  role: Role;
  children: React.ReactNode;
}) {
  const { startNextStep, isNextStepVisible, currentStep, currentTour } =
    useNextStep();
  const pathname = usePathname();
  const isDesktop = useIsDesktop();
  const reduceMotion = useReducedMotion();
  const startedForUserRef = useRef<string | null>(null);
  const wasVisibleRef = useRef(false);

  useEffect(() => {
    startedForUserRef.current = autoStartOnce({
      userId,
      role,
      isDesktop,
      startedForUserId: startedForUserRef.current,
      isDone: isOnboardingDone,
      start: startNextStep,
    });
  }, [isDesktop, role, startNextStep, userId]);

  // Keep the highlighted sidebar at the top while a tour is active so the
  // brand block is never clipped and no scrollbar appears inside the
  // spotlight. Normal scrolling returns as soon as the tour closes.
  useEffect(() => {
    if (!isNextStepVisible || typeof document === "undefined") return;
    const scroller = document.querySelector<HTMLElement>(
      "[data-sidebar-scroll]",
    );
    if (!scroller) return;
    const previousOverflowY = scroller.style.overflowY;
    const previousScrollTop = scroller.scrollTop;
    // `clip` makes the container non-scrollable even for programmatic
    // `scrollIntoView` calls, so NextStepJS cannot push the brand out of view.
    scroller.style.overflowY = "clip";
    scroller.scrollTop = 0;
    return () => {
      scroller.style.overflowY = previousOverflowY;
      scroller.scrollTop = previousScrollTop;
    };
  }, [isNextStepVisible]);

  // Return focus to the Panduan button (or the mobile menu button fallback)
  // once the tour closes. If no trigger was remembered (auto-start, Esc) or
  // the remembered trigger is hidden after a resize, focus the visible fallback.
  useEffect(() => {
    if (isNextStepVisible) {
      wasVisibleRef.current = true;
      return;
    }
    if (!wasVisibleRef.current) return;
    wasVisibleRef.current = false;
    const trigger = takeTourTrigger();
    restoreTourFocus(trigger, onboardingFallback());
  }, [isNextStepVisible]);

  // Keep the top spotlight clearance intact: if NextStep's scroll puts a
  // header or navigation target within 12px of the viewport top, nudge the
  // page back up so the 8px ring above it is never clipped. Scrolling does
  // not change document coordinates, so the overlay stays aligned.
  useEffect(() => {
    if (!isNextStepVisible) return;
    const tour = ONBOARDING_TOURS.find((item) => item.tour === currentTour);
    const selector = tour?.steps[currentStep]?.selector;
    if (!selector) return;
    let cancelled = false;
    const timers: number[] = [];
    const adjust = () => {
      if (cancelled || typeof document === "undefined") return;
      const target = document.querySelector<HTMLElement>(selector);
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const clearance = 12;
      if (rect.top < clearance && window.scrollY > 0) {
        const move = Math.min(window.scrollY, clearance - rect.top);
        if (move > 0) window.scrollBy(0, -move);
      }
    };
    adjust();
    for (const delay of [80, 220, 500, 900]) {
      timers.push(window.setTimeout(adjust, delay));
    }
    return () => {
      cancelled = true;
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [currentStep, currentTour, isNextStepVisible, pathname]);

  const markDone = useCallback(
    (tourName: string | null) => {
      markDoneForTour(userId, tourName);
    },
    [userId],
  );

  return (
    <NextStep
      steps={ONBOARDING_TOURS}
      cardComponent={TourCard}
      shadowRgb="15, 23, 42"
      shadowOpacity="0.45"
      disableConsoleLogs
      cardTransition={
        reduceMotion ? { duration: 0 } : { ease: "easeOut", duration: 0.25 }
      }
      onComplete={markDone}
      onSkip={(_step, tourName) => markDone(tourName)}
    >
      <div inert={isNextStepVisible || undefined}>{children}</div>
    </NextStep>
  );
}

/**
 * Client onboarding boundary for the internal app shell (ADR 0039–0047).
 * Only mounted in app/(app)/layout.tsx, never on /login or /iuran-warga.
 */
export function OnboardingProvider({
  userId,
  role,
  children,
}: {
  userId: string;
  role: Role;
  children: React.ReactNode;
}) {
  return (
    <NextStepProvider>
      <OnboardingController userId={userId} role={role}>
        {children}
      </OnboardingController>
    </NextStepProvider>
  );
}

"use client";

import { useRef } from "react";
import { CircleHelp } from "lucide-react";
import { useNextStep } from "nextstepjs";
import { Button } from "@/components/ui/button";
import type { Role } from "@/lib/domain/types";
import {
  canReplayTour,
  isDesktopViewport,
} from "@/lib/onboarding/controller";
import { rememberTourTrigger } from "@/lib/onboarding/focus";
import { onboardingTourId } from "./tours";

/**
 * Replay button in the shell footer (ADR 0045). Starts the tour for the active
 * role and viewport; does nothing while a tour is already running.
 */
export function OnboardingHelpButton({
  role,
  onNavigate,
}: {
  role: Role;
  onNavigate?: () => void;
}) {
  const { startNextStep, currentTour, isNextStepVisible } = useNextStep();
  const buttonRef = useRef<HTMLButtonElement>(null);

  function handleClick() {
    if (!canReplayTour({ isNextStepVisible, currentTour })) return;
    rememberTourTrigger(buttonRef.current);
    const isDesktop = isDesktopViewport(
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia.bind(window)
        : null,
    );
    onNavigate?.();
    startNextStep(onboardingTourId(role, isDesktop));
  }

  return (
    <Button
      ref={buttonRef}
      type="button"
      variant="outline"
      data-onboarding-help
      className="min-h-11 w-full"
      onClick={handleClick}
    >
      <CircleHelp aria-hidden="true" />
      Panduan
    </Button>
  );
}

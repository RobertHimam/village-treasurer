"use client";

import { useEffect, useId, useRef } from "react";
import type { KeyboardEvent } from "react";
import type { CardComponentProps } from "nextstepjs";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { clampCardShift } from "@/lib/onboarding/card-position";
import { getTrapFocusIndex } from "@/lib/onboarding/focus";

/**
 * Custom NextStepJS card (ADR 0043). Uses the app Card/Button, Lucide step
 * icons and Indonesian controls; no external stylesheet or emoji.
 */
export function TourCard({
  step,
  currentStep,
  totalSteps,
  nextStep,
  prevStep,
  skipTour,
  arrow,
}: CardComponentProps) {
  const titleId = useId();
  const contentId = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const isFirst = currentStep === 0;
  const isLast = currentStep === totalSteps - 1;
  const nextLabel = isLast ? "Selesai" : isFirst ? "Mulai" : "Berikutnya";
  const canSkip = step.showSkip !== false && typeof skipTour === "function";

  // Move focus into the card on first render and on every step change so
  // keyboard and screen-reader users land on the primary control.
  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, [currentStep]);

  // If the current target exists but is hidden (for example the desktop
  // sidebar after resizing below 1024px mid-tour), NextStepJS positions the
  // card at the top-left corner. Shift it back inside the viewport instead of
  // restarting the tour.
  useEffect(() => {
    const card = cardRef.current;
    if (!card || typeof window === "undefined") return;
    const selector = step.selector;
    let raf = 0;
    const reposition = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (!card) return;
        card.style.transform = "";
        if (!selector) return;
        const target = document.querySelector(selector);
        if (!target || target.getClientRects().length > 0) return;
        const rect = card.getBoundingClientRect();
        const { dx, dy } = clampCardShift(rect, {
          width: window.innerWidth,
          height: window.innerHeight,
        });
        if (dx !== 0 || dy !== 0) {
          card.style.transform = `translate(${dx}px, ${dy}px)`;
        }
      });
    };
    reposition();
    window.addEventListener("resize", reposition);
    const wrapper = card.parentElement;
    const pointer = wrapper?.parentElement;
    const observer =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(reposition)
        : null;
    if (observer && wrapper) {
      observer.observe(wrapper, {
        attributes: true,
        attributeFilter: ["style"],
      });
    }
    if (observer && pointer) {
      observer.observe(pointer, {
        attributes: true,
        attributeFilter: ["style"],
      });
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", reposition);
      observer?.disconnect();
      card.style.transform = "";
    };
  }, [currentStep, step.selector]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") return;
    const root = cardRef.current;
    if (!root) return;
    const focusable = Array.from(
      root.querySelectorAll<HTMLElement>("button:not([disabled])"),
    ).filter((node) => node.getClientRects().length > 0);
    const active = document.activeElement;
    const activeIndex = active instanceof HTMLElement ? focusable.indexOf(active) : -1;
    const nextIndex = getTrapFocusIndex(
      activeIndex,
      focusable.length,
      event.shiftKey,
    );
    event.preventDefault();
    if (nextIndex === null) return;
    focusable[nextIndex].focus({ preventScroll: true });
  }

  return (
    <Card
      ref={cardRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={contentId}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className="relative w-[min(22rem,calc(100vw-1.5rem))] max-w-[calc(100vw-1.5rem)] gap-3 rounded-2xl border-line bg-card py-5 text-card-foreground shadow-lg motion-reduce:transition-none"
    >
      {arrow}
      <CardHeader className="gap-2">
        <div className="flex items-center justify-between gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-blue-soft text-blue">
            {step.icon}
          </span>
          <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
            Langkah {currentStep + 1} dari {totalSteps}
          </span>
        </div>
        <CardTitle id={titleId} className="text-[15px] leading-snug">
          {step.title}
        </CardTitle>
      </CardHeader>
      <CardContent
        id={contentId}
        className="text-[12.5px] leading-relaxed text-muted-foreground"
      >
        {step.content}
      </CardContent>
      <CardFooter className="flex flex-wrap items-center justify-between gap-2">
        {canSkip ? (
          <Button
            type="button"
            variant="ghost"
            onClick={skipTour}
            className="min-h-11 px-3 text-muted-foreground"
          >
            Lewati
          </Button>
        ) : (
          <span aria-hidden="true" />
        )}
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {!isFirst ? (
            <Button
              type="button"
              variant="outline"
              onClick={prevStep}
              className="min-h-11"
            >
              Sebelumnya
            </Button>
          ) : null}
          <Button
            ref={primaryRef}
            type="button"
            onClick={nextStep}
            className="min-h-11"
          >
            {nextLabel}
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}

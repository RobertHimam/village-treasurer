import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { TourCard } from "@/components/onboarding/tour-card";
import { ONBOARDING_TOURS } from "@/components/onboarding/tours";

const root = process.cwd();
const read = (relative: string) =>
  readFileSync(path.join(root, relative), "utf8");

const TOUR_FILES = [
  "lib/onboarding/storage.ts",
  "lib/onboarding/controller.ts",
  "lib/onboarding/focus.ts",
  "components/onboarding/tours.tsx",
  "components/onboarding/tour-card.tsx",
  "components/onboarding/onboarding-provider.tsx",
  "components/onboarding/onboarding-help-button.tsx",
];

describe("onboarding placement and shell contract (ADR 0039–0047)", () => {
  it("mounts OnboardingProvider only in the internal app layout", () => {
    const layout = read("app/(app)/layout.tsx");
    expect(layout).toContain(
      'import { OnboardingProvider } from "@/components/onboarding/onboarding-provider"',
    );
    expect(layout).toContain("<OnboardingProvider");
    expect(layout).toContain("userId={user.id}");
    expect(layout).toContain("role={user.role}");
    expect(layout).toContain("</OnboardingProvider>");

    for (const file of [
      "app/layout.tsx",
      "app/login/page.tsx",
      "app/iuran-warga/page.tsx",
      "app/akses-ditolak/page.tsx",
    ]) {
      const text = read(file);
      expect(text, file).not.toContain("nextstepjs");
      expect(text, file).not.toContain("OnboardingProvider");
      expect(text, file).not.toContain("components/onboarding");
    }
  });

  it("uses NextStepProvider, NextStep and the custom card with the approved overlay", () => {
    const provider = read("components/onboarding/onboarding-provider.tsx");
    expect(provider).toContain('"use client"');
    expect(provider).toContain("NextStepProvider");
    expect(provider).toContain("<NextStep");
    expect(provider).toContain("steps={ONBOARDING_TOURS}");
    expect(provider).toContain("cardComponent={TourCard}");
    expect(provider).toContain('shadowRgb="15, 23, 42"');
    expect(provider).toContain('shadowOpacity="0.45"');
    expect(provider).toContain("disableConsoleLogs");
    expect(provider).toContain("onComplete={markDone}");
    expect(provider).toContain("onSkip=");
    expect(provider).toContain("startNextStep");
    expect(provider).toContain("startedForUserRef");
    expect(provider).toContain("autoStartOnce");
    expect(provider).toContain("markDoneForTour");
    expect(provider).toContain("matchMedia");
    expect(provider).toContain("isOnboardingDone");
    expect(provider).toContain("useReducedMotion");
    expect(provider).toContain("useNextStep");
    expect(provider).toContain("inert={isNextStepVisible || undefined}");
    expect(provider).toContain("data-sidebar-scroll");
    expect(provider).toContain("restoreTourFocus");
    expect(provider).toContain("takeTourTrigger");
    expect(provider).toContain("onboardingFallback");
    expect(provider).toContain("restoreTourFocus(trigger, onboardingFallback())");
    expect(provider).toContain('data-onboarding-help');
    expect(provider).toContain('"tour-menu-button"');
    expect(provider).toContain("rect.top < clearance");

    const controller = read("lib/onboarding/controller.ts");
    expect(controller).toContain("isDesktop === null");
    expect(controller).toContain("startedForUserId === userId");
    expect(controller).toContain("onboardingTourId(role, isDesktop)");
    expect(controller).toContain("isOnboardingTourId(tourName)");
    expect(controller).toContain("markOnboardingDone(userId, storage)");
  });

  it("keeps onboarding read-only with no server action, fetch or storage API write", () => {
    for (const file of TOUR_FILES) {
      const text = read(file);
      expect(text, file).not.toContain('"use server"');
      expect(text, file).not.toContain("app/actions");
      expect(text, file).not.toContain("fetch(");
      expect(text, file).not.toContain("supabase");
      expect(text, file).not.toContain("batchUpdate");
      expect(text, file).not.toContain("append");
    }
  });

  it("puts a full-width 44px Panduan button in SidebarFooter", () => {
    const footer = read("components/shell/sidebar-footer.tsx");
    expect(footer).toContain("OnboardingHelpButton");
    expect(footer).toContain(
      "<OnboardingHelpButton role={role} onNavigate={onNavigate} />",
    );
    expect(footer).toContain("Keluar");

    const mobile = read("components/shell/mobile-nav.tsx");
    expect(mobile).toContain("onNavigate={() => setOpen(false)}");

    const help = read(
      "components/onboarding/onboarding-help-button.tsx",
    );
    expect(help).toContain('"use client"');
    expect(help).toContain("CircleHelp");
    expect(help).toContain('from "nextstepjs"');
    expect(help).toContain("startNextStep");
    expect(help).toContain("isNextStepVisible");
    expect(help).toContain("currentTour");
    expect(help).toContain("onboardingTourId(role, isDesktop)");
    expect(help).toContain('type="button"');
    expect(help).toContain('variant="outline"');
    expect(help).toContain("min-h-11");
    expect(help).toContain("w-full");
    expect(help).toContain("Panduan");
    expect(help).toContain("onNavigate");
    expect(help).toContain("canReplayTour");
    expect(help).toContain("isDesktopViewport");
    expect(help).toContain("rememberTourTrigger");
    expect(help).toContain("data-onboarding-help");
  });

  it("wires the stable tour selectors in the shell and page headers", () => {
    const sidebarNav = read("components/shell/sidebar-nav.tsx");
    expect(sidebarNav).toContain("id?: string");
    expect(sidebarNav).toContain("<nav id={id}");

    const layout = read("app/(app)/layout.tsx");
    expect(layout).toContain('<SidebarNav id="tour-sidebar-nav" />');
    expect(layout).toContain("data-sidebar-scroll");

    const mobile = read("components/shell/mobile-nav.tsx");
    expect(mobile).toContain('id="tour-menu-button"');
    expect(mobile).toContain('id="tour-drawer-nav"');
    expect(mobile).toContain("<SidebarNav");
    expect(mobile).not.toContain('id="tour-sidebar-nav"');

    const pageHeader = read("components/shell/page-header.tsx");
    expect(pageHeader).toContain("id?: string");
    expect(pageHeader).toContain("id={id}");
  });
});

describe("onboarding target ids on the five core pages", () => {
  const pages = [
    ["app/(app)/page.tsx", "tour-ringkasan-header", 2],
    ["app/(app)/transaksi/page.tsx", "tour-transaksi-header", 2],
    ["app/(app)/iuran/page.tsx", "tour-iuran-header", 2],
    ["app/(app)/tunggakan/page.tsx", "tour-tunggakan-header", 2],
    ["app/(app)/laporan/page.tsx", "tour-laporan-header", 3],
  ] as const;

  for (const [file, id, expectedBranches] of pages) {
    it(`${file} renders #${id} on every branch`, () => {
      const text = read(file);
      const pageHeaders = text.match(/<PageHeader\b/g) ?? [];
      const idMatches = text.match(new RegExp(`id="${id}"`, "g")) ?? [];
      expect(pageHeaders.length, file).toBe(expectedBranches);
      expect(idMatches.length, file).toBe(expectedBranches);
    });
  }
});

describe("custom tour card (ADR 0043)", () => {
  const card = read("components/onboarding/tour-card.tsx");

  it("uses the app Card/Button, Lucide icon slot, arrow and Indonesian labels", () => {
    expect(card).toContain('"use client"');
    expect(card).toContain('from "@/components/ui/card"');
    expect(card).toContain('from "@/components/ui/button"');
    expect(card).toContain("CardHeader");
    expect(card).toContain("CardFooter");
    expect(card).toContain("arrow");
    expect(card).toContain("Langkah {currentStep + 1} dari {totalSteps}");
    expect(card).toContain("Lewati");
    expect(card).toContain("Sebelumnya");
    expect(card).toContain("Berikutnya");
    expect(card).toContain("Mulai");
    expect(card).toContain("Selesai");
    expect(card).toContain("min-h-11");
    expect(card).toContain("motion-reduce:transition-none");
    expect(card).toContain('aria-modal="true"');
    expect(card).toContain("aria-labelledby={titleId}");
    expect(card).toContain("aria-describedby={contentId}");
    expect(card).toContain("tabIndex={-1}");
    expect(card).toContain("onKeyDown={handleKeyDown}");
    expect(card).toContain("getTrapFocusIndex");
    expect(card).toContain("primaryRef.current?.focus");
    expect(card).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("does not keep a dead default export in tours.tsx", () => {
    const tours = read("components/onboarding/tours.tsx");
    expect(tours).not.toContain("export default");
    expect(tours).not.toContain("Kept for tests");
  });

  const stepIcon = ONBOARDING_TOURS[0].steps[0].icon;

  function renderCard(
    currentStep: number,
    totalSteps = 8,
    showSkip = true,
  ): string {
    const step = {
      ...ONBOARDING_TOURS[0].steps[Math.min(currentStep, 7)],
      icon: stepIcon,
      showSkip,
    };
    return renderToStaticMarkup(
      createElement(TourCard, {
        step,
        currentStep,
        totalSteps,
        nextStep: vi.fn(),
        prevStep: vi.fn(),
        skipTour: vi.fn(),
        arrow: createElement("span", { "data-tour-arrow": "true" }),
      }),
    );
  }

  it("renders Mulai on the first step without Sebelumnya", () => {
    const html = renderCard(0);
    expect(html).toContain("Langkah 1 dari 8");
    expect(html).toContain("Mulai");
    expect(html).toContain("Lewati");
    expect(html).not.toContain("Sebelumnya");
    expect(html).toContain('data-tour-arrow="true"');
    expect(html).toContain('data-slot="card"');
    expect(html).toContain('data-slot="button"');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('tabindex="-1"');
  });

  it("renders Sebelumnya and Berikutnya on a middle step", () => {
    const html = renderCard(3);
    expect(html).toContain("Langkah 4 dari 8");
    expect(html).toContain("Sebelumnya");
    expect(html).toContain("Berikutnya");
    expect(html).toContain("Lewati");
  });

  it("renders Selesai on the last step and hides Lewati when showSkip is false", () => {
    const html = renderCard(7, 8, false);
    expect(html).toContain("Langkah 8 dari 8");
    expect(html).toContain("Selesai");
    expect(html).toContain("Sebelumnya");
    expect(html).not.toContain("Lewati");
  });
});

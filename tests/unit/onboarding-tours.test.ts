import { describe, expect, it } from "vitest";
import {
  ONBOARDING_DESKTOP_QUERY,
  ONBOARDING_TOUR_IDS,
  ONBOARDING_TOURS,
  isOnboardingTourId,
  onboardingTourId,
} from "@/components/onboarding/tours";
import type { Tour } from "nextstepjs";

function tourById(id: string): Tour {
  const tour = ONBOARDING_TOURS.find((item) => item.tour === id);
  if (!tour) throw new Error(`Missing tour ${id}`);
  return tour;
}

function texts(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) texts(item, out);
  } else if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if ("props" in record) {
      const props = record.props as Record<string, unknown> | undefined;
      if (props) {
        if (typeof props.children === "string") out.push(props.children);
        else if (props.children) texts(props.children, out);
      }
    }
  }
  return out;
}

const SELECTORS_DESKTOP = [
  undefined,
  "#tour-sidebar-nav",
  "#tour-ringkasan-header",
  "#tour-transaksi-header",
  "#tour-iuran-header",
  "#tour-tunggakan-header",
  "#tour-laporan-header",
  undefined,
];
const SELECTORS_MOBILE = [
  undefined,
  "#tour-menu-button",
  "#tour-ringkasan-header",
  "#tour-transaksi-header",
  "#tour-iuran-header",
  "#tour-tunggakan-header",
  "#tour-laporan-header",
  undefined,
];
const ALLOWED_SELECTORS = [
  "#tour-sidebar-nav",
  "#tour-menu-button",
  "#tour-ringkasan-header",
  "#tour-transaksi-header",
  "#tour-iuran-header",
  "#tour-tunggakan-header",
  "#tour-laporan-header",
];

describe("onboarding tour definitions (ADR 0039–0047)", () => {
  it("selects the four role/screen tour ids and recognises only those", () => {
    expect(ONBOARDING_DESKTOP_QUERY).toBe("(min-width: 1024px)");
    expect(onboardingTourId("bendahara", true)).toBe(
      "onboarding-bendahara-desktop",
    );
    expect(onboardingTourId("bendahara", false)).toBe(
      "onboarding-bendahara-mobile",
    );
    expect(onboardingTourId("ketua_rt", true)).toBe(
      "onboarding-ketua-rt-desktop",
    );
    expect(onboardingTourId("ketua_rt", false)).toBe(
      "onboarding-ketua-rt-mobile",
    );
    expect(Object.keys(ONBOARDING_TOUR_IDS)).toEqual(["bendahara", "ketua_rt"]);

    for (const id of [
      "onboarding-bendahara-desktop",
      "onboarding-bendahara-mobile",
      "onboarding-ketua-rt-desktop",
      "onboarding-ketua-rt-mobile",
    ]) {
      expect(isOnboardingTourId(id), id).toBe(true);
    }
    expect(isOnboardingTourId("other-tour")).toBe(false);
    expect(isOnboardingTourId(null)).toBe(false);
    expect(isOnboardingTourId(undefined)).toBe(false);
  });

  it("ships four variants with eight steps in the approved order", () => {
    expect(ONBOARDING_TOURS.map((item) => item.tour)).toEqual([
      "onboarding-bendahara-desktop",
      "onboarding-bendahara-mobile",
      "onboarding-ketua-rt-desktop",
      "onboarding-ketua-rt-mobile",
    ]);
    for (const tour of ONBOARDING_TOURS) {
      expect(tour.steps, tour.tour).toHaveLength(8);
      expect(tour.steps[0].title).toBe("Selamat datang di Kas RT 31");
      expect(tour.steps[7].title).toBe("Tur selesai");
    }
  });

  it("keeps the same routes and closing rules on every variant", () => {
    for (const tour of ONBOARDING_TOURS) {
      const steps = tour.steps;
      expect(steps[0].nextRoute, tour.tour).toBeUndefined();
      expect(steps[0].prevRoute, tour.tour).toBeUndefined();
      expect(steps[1].nextRoute, tour.tour).toBe("/");
      expect(steps[2].nextRoute, tour.tour).toBe("/transaksi");
      expect(steps[3].prevRoute, tour.tour).toBe("/");
      expect(steps[3].nextRoute, tour.tour).toBe("/iuran");
      expect(steps[4].prevRoute, tour.tour).toBe("/transaksi");
      expect(steps[4].nextRoute, tour.tour).toBe("/tunggakan");
      expect(steps[5].prevRoute, tour.tour).toBe("/iuran");
      expect(steps[5].nextRoute, tour.tour).toBe("/laporan");
      expect(steps[6].prevRoute, tour.tour).toBe("/tunggakan");
      expect(steps[6].nextRoute, tour.tour).toBe("/");
      expect(steps[7].prevRoute, tour.tour).toBe("/laporan");
      expect(steps[7].nextRoute, tour.tour).toBeUndefined();

      expect(steps[7].selector, tour.tour).toBeUndefined();
      expect(steps[0].selector, tour.tour).toBeUndefined();
      for (let index = 1; index <= 6; index += 1) {
        expect(steps[index].disableInteraction, tour.tour).toBe(true);
      }
      for (let index = 0; index < 7; index += 1) {
        expect(steps[index].showSkip, tour.tour).toBe(true);
      }
      expect(steps[7].showSkip, tour.tour).toBe(false);
      for (const step of steps) {
        expect(step.pointerPadding, tour.tour).toBe(8);
        expect(step.pointerRadius, tour.tour).toBe(4);
      }
      // Selector steps keep a scroll offset so the spotlight ring is not
      // clipped at the top edge.
      for (const step of steps.filter((item) => item.selector)) {
        expect(step.scrollOffset, tour.tour).toBeGreaterThanOrEqual(8);
      }
    }
  });

  it("uses responsive navigation selectors and never opens the drawer", () => {
    for (const role of ["bendahara", "ketua_rt"] as const) {
      const desktop = tourById(
        role === "bendahara"
          ? "onboarding-bendahara-desktop"
          : "onboarding-ketua-rt-desktop",
      );
      const mobile = tourById(
        role === "bendahara"
          ? "onboarding-bendahara-mobile"
          : "onboarding-ketua-rt-mobile",
      );
      expect(desktop.steps.map((step) => step.selector)).toEqual(
        SELECTORS_DESKTOP,
      );
      expect(mobile.steps.map((step) => step.selector)).toEqual(
        SELECTORS_MOBILE,
      );
      expect(desktop.steps[1].content).toContain("sidebar");
      expect(mobile.steps[1].content).toContain("Tombol menu");
    }
  });

  it("only targets stable header/navigation wrappers, never Bendahara-only buttons", () => {
    for (const tour of ONBOARDING_TOURS) {
      for (const step of tour.steps) {
        if (step.selector) {
          expect(ALLOWED_SELECTORS, tour.tour).toContain(step.selector);
          expect(step.selector, tour.tour).not.toContain("Catat transaksi");
          expect(step.selector, tour.tour).not.toContain("Terima iuran");
          expect(step.selector, tour.tour).not.toContain("bendahara");
        }
      }
      if (tour.tour.includes("mobile")) {
        expect(tour.steps.map((step) => step.selector)).not.toContain(
          "#tour-sidebar-nav",
        );
      } else {
        expect(tour.steps.map((step) => step.selector)).not.toContain(
          "#tour-menu-button",
        );
      }
    }
  });

  it("adapts the copy to the role without teaching write actions to Ketua RT", () => {
    const bendahara = tourById("onboarding-bendahara-desktop");
    const ketua = tourById("onboarding-ketua-rt-desktop");

    expect(bendahara.steps[0].content).toContain("Bendahara");
    expect(bendahara.steps[0].content).toContain("mencatat");
    expect(bendahara.steps[3].content).toContain("Catat transaksi");
    expect(bendahara.steps[4].content).toContain("Terima iuran");

    expect(ketua.steps[0].content).toContain("Ketua RT");
    expect(ketua.steps[0].content).toContain("hanya-baca");
    expect(ketua.steps[3].content).toContain("hanya-baca");
    expect(ketua.steps[4].content).toContain("hanya membaca");
    for (const step of ketua.steps) {
      expect(String(step.content), step.title).not.toContain("Catat transaksi");
      expect(String(step.content), step.title).not.toContain("Terima iuran");
      expect(step.title).not.toContain("Catat transaksi");
      expect(step.title).not.toContain("Terima iuran");
    }
    expect(bendahara.steps[0].content).not.toBe(ketua.steps[0].content);
    expect(bendahara.steps[3].content).not.toBe(ketua.steps[3].content);
    expect(bendahara.steps[4].content).not.toBe(ketua.steps[4].content);
  });

  it("mentions Panduan in the closing step and contains no emoji", () => {
    for (const tour of ONBOARDING_TOURS) {
      expect(tour.steps[7].content).toContain("Panduan");
      const all = texts(tour.steps.flatMap((step) => [step.title, step.content, step.icon])).join(
        "\n",
      );
      expect(all, tour.tour).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });
});

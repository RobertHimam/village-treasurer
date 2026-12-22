import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Topbar } from "@/components/shell/topbar";
import {
  formatDateLongID,
  formatDateMonthLongID,
} from "@/lib/domain/date";
import {
  formatPercentID,
  formatRupiah,
  formatRupiahCompact,
} from "@/lib/domain/money";
import { buildMonthlyRecap } from "@/lib/domain/recap";
import type { Rate, Receipt } from "@/lib/domain/dues";

const RATE: Rate = {
  id: "rate-2026",
  year: 2026,
  effectiveFrom: "2026-01-01",
  total: 65_000,
  kasRt: 57_000,
  dansos: 5_000,
  seventeen: 3_000,
};

function receipt(
  number: string,
  date: string,
  householdId: string,
  total: number,
  split = { kasRt: 57_000, dansos: 5_000, seventeen: 3_000 },
): Receipt {
  return {
    number,
    date,
    recordedBy: "bendahara@kast31.id",
    household: {
      id: householdId,
      houseNo: "1 A",
      headName: "TEST",
      active: true,
      joinedOn: "",
    },
    periods: [],
    total,
    split,
  };
}

describe("Indonesian date and compact money helpers", () => {
  it("formats long Indonesian dates deterministically and rejects invalid dates", () => {
    expect(formatDateLongID("2026-12-22")).toBe("Selasa, 22 Desember 2026");
    expect(formatDateLongID("2026-12-18")).toBe("Jumat, 18 Desember 2026");
    expect(formatDateLongID("2026-01-01")).toBe("Kamis, 1 Januari 2026");
    expect(formatDateLongID("not-a-date")).toBe("not-a-date");
    expect(formatDateLongID("2026-02-30")).toBe("2026-02-30");
    expect(formatDateLongID("2026-13-01")).toBe("2026-13-01");
    expect(formatDateMonthLongID("2026-12-18")).toBe("18 Desember 2026");
    expect(formatDateMonthLongID("2026-02-30")).toBe("2026-02-30");
    expect(formatDateMonthLongID("2026-13-01")).toBe("2026-13-01");
  });

  it("formats compact rupiah in millions and billions without trailing zeros", () => {
    expect(formatRupiahCompact(12_418_000)).toBe("Rp 12,4 jt");
    expect(formatRupiahCompact(10_368_000)).toBe("Rp 10,4 jt");
    expect(formatRupiahCompact(2_150_000)).toBe("Rp 2,15 jt");
    expect(formatRupiahCompact(1_000_000)).toBe("Rp 1 jt");
    expect(formatRupiahCompact(-12_418_000)).toBe("-Rp 12,4 jt");
    expect(formatRupiahCompact(850_000)).toBe(formatRupiah(850_000));
    expect(formatRupiahCompact(999_500)).toBe("Rp 999.500");
    expect(formatRupiahCompact(-999_500)).toBe("-Rp 999.500");
    expect(formatRupiahCompact(999_500_000)).toBe("Rp 999,5 jt");
    expect(formatRupiahCompact(999_950_000)).toBe("Rp 1 M");
    expect(formatRupiahCompact(1_000_000_000)).toBe("Rp 1 M");
    expect(formatRupiahCompact(1_200_000_000)).toBe("Rp 1,2 M");
    expect(formatRupiahCompact(12_400_000_000)).toBe("Rp 12,4 M");
    expect(formatRupiahCompact(-1_500_000_000)).toBe("-Rp 1,5 M");
  });

  it("formats percentages with an Indonesian decimal comma", () => {
    expect(formatPercentID(93.8)).toBe("93,8%");
    expect(formatPercentID(100)).toBe("100,0%");
    expect(formatPercentID(Number.NaN)).toBe("0,0%");
  });
});

describe("Rekap Iuran monthly recap helper", () => {
  it("computes target, unique households, variance and split for the month", () => {
    const receipts = [
      receipt("KT-202612-0001", "2026-12-03", "kk-1", 130_000, {
        kasRt: 114_000,
        dansos: 10_000,
        seventeen: 6_000,
      }),
      receipt("KT-202612-0002", "2026-12-04", "kk-2", 65_000),
      receipt("KT-202612-0003", "2026-12-05", "kk-1", 65_000),
      receipt("KT-202611-0099", "2026-11-28", "kk-3", 999_000), // previous month
    ];
    const recap = buildMonthlyRecap({
      receipts,
      activeHouseholdIds: Array.from({ length: 97 }, (_, index) => `kk-${index + 1}`),
      rate: RATE,
      monthKey: "2026-12",
    });
    expect(recap.rateAvailable).toBe(true);
    expect(recap.target).toBe(6_305_000);
    expect(recap.collected).toBe(260_000);
    expect(recap.receiptCount).toBe(3);
    expect(recap.paidHouseholdCount).toBe(2);
    expect(recap.variance).toBe(260_000 - 6_305_000);
    expect(recap.split).toEqual({
      kasRt: 57_000 * 4,
      dansos: 5_000 * 4,
      seventeen: 3_000 * 4,
    });
    expect(recap.percentLabel).toBe("4,1%");
    expect(recap.barPercent).toBeGreaterThan(0);
    expect(recap.barPercent).toBeLessThanOrEqual(100);
  });

  it("clamps the progress bar at 100 when collections exceed target", () => {
    const receipts = [
      receipt("KT-202612-0001", "2026-12-01", "kk-1", 200_000),
    ];
    const recap = buildMonthlyRecap({
      receipts,
      activeHouseholdIds: ["kk-1", "kk-2"],
      rate: RATE,
      monthKey: "2026-12",
    });
    expect(recap.target).toBe(130_000);
    expect(recap.variance).toBe(70_000);
    expect(recap.percent).toBeCloseTo(153.846, 2);
    expect(recap.barPercent).toBe(100);
  });

  it("handles no rate or zero target without dividing by zero", () => {
    const receipts = [receipt("KT-202612-0001", "2026-12-01", "kk-1", 65_000)];
    const noRate = buildMonthlyRecap({
      receipts,
      activeHouseholdIds: ["kk-1", "kk-2"],
      rate: null,
      monthKey: "2026-12",
    });
    expect(noRate.rateAvailable).toBe(false);
    expect(noRate.target).toBe(0);
    expect(noRate.collected).toBe(65_000);
    expect(noRate.percent).toBe(0);
    expect(noRate.barPercent).toBe(0);
    expect(noRate.variance).toBe(65_000);
    expect(noRate.percentLabel).toBe("0,0%");

    const noActive = buildMonthlyRecap({
      receipts: [],
      activeHouseholdIds: [],
      rate: RATE,
      monthKey: "2026-12",
    });
    expect(noActive.target).toBe(0);
    expect(noActive.percent).toBe(0);
    expect(noActive.barPercent).toBe(0);
    expect(noActive.collected).toBe(0);
    expect(noActive.paidHouseholdCount).toBe(0);
    expect(noActive.rateAvailable).toBe(true);
  });

  it("counts only active households in N so N never exceeds M", () => {
    const receipts = [
      receipt("KT-202612-0001", "2026-12-02", "kk-1", 65_000),
      receipt("KT-202612-0002", "2026-12-03", "kk-2", 130_000, {
        kasRt: 114_000,
        dansos: 10_000,
        seventeen: 6_000,
      }),
      receipt("KT-202612-0003", "2026-12-04", "kk-inactive", 65_000),
    ];
    const recap = buildMonthlyRecap({
      receipts,
      activeHouseholdIds: ["kk-1", "kk-2"],
      rate: RATE,
      monthKey: "2026-12",
    });
    expect(recap.activeHouseholdCount).toBe(2);
    expect(recap.paidHouseholdCount).toBe(2);
    expect(recap.paidHouseholdCount).toBeLessThanOrEqual(
      recap.activeHouseholdCount,
    );
    // Money received this month still counts even if the KK was later
    // deactivated; only the "N dari M KK aktif" numerator is filtered.
    expect(recap.collected).toBe(260_000);
    expect(recap.target).toBe(130_000);
    expect(recap.variance).toBe(130_000);
    expect(recap.split).toEqual({
      kasRt: 57_000 * 4,
      dansos: 5_000 * 4,
      seventeen: 3_000 * 4,
    });
  });
});

describe("redesigned shell contracts", () => {
  const root = process.cwd();
  const read = (relative: string) =>
    import("node:fs").then((fs) => fs.readFileSync(`${root}/${relative}`, "utf8"));

  it("renders a status chip without a bell and distinguishes demo from production", async () => {
    const production = renderToStaticMarkup(
      createElement(Topbar, {
        dateLabel: "Selasa, 22 Desember 2026",
        demo: false,
      }),
    );
    expect(production).toContain("Tersinkron dengan spreadsheet");
    expect(production).toContain('data-status-chip="production"');
    expect(production).not.toContain("Mode demo");
    expect(production).not.toContain("<button");

    const demo = renderToStaticMarkup(
      createElement(Topbar, {
        dateLabel: "Selasa, 22 Desember 2026",
        demo: true,
      }),
    );
    expect(demo).toContain("Mode demo");
    expect(demo).toContain('data-status-chip="demo"');
    expect(demo).not.toContain("Tersinkron dengan spreadsheet");

    const source = await read("components/shell/topbar.tsx");
    expect(source).not.toContain("<Bell");
    expect(source).not.toContain("aria-label");
    expect(production).not.toContain("aria-label=\"Notifikasi");
  });

  it("loads Inter from next/font/google in the root layout", async () => {
    const layout = await read("app/layout.tsx");
    expect(layout).toContain('from "next/font/google"');
    expect(layout).toContain("Inter(");
    expect(layout).toContain('subsets: ["latin"]');
    expect(layout).toContain("inter.variable");
  });

  it("has five mobile bottom tabs and only one tour-menu-button id", async () => {
    const mobile = await read("components/shell/mobile-nav.tsx");
    expect(mobile).toContain("BOTTOM_TABS");
    for (const label of ["Ringkasan", "Transaksi", "Iuran", "Laporan"]) {
      expect(mobile).toContain(`label: "${label}"`);
    }
    expect(mobile).toMatch(/>\s*Menu\s*<\/button>/);
    expect(mobile).toContain("grid-cols-5");
    expect(mobile.split('id="tour-menu-button"').length - 1).toBe(1);
    expect(mobile).toContain("bottom-tabbar");
    expect(mobile).toContain("safe-area-inset-bottom");
    const layout = await read("app/(app)/layout.tsx");
    expect(layout).toContain("<Topbar");
    expect(layout).toContain("formatDateLongID");
    expect(layout).toContain("sm:pb-28");
    expect(layout).not.toContain("sm:py-6");
  });

  it("hides the PDF parity chip when PDF is blocked", async () => {
    const laporan = await read("app/(app)/laporan/page.tsx");
    expect(laporan).toMatch(/\{!block \? \(\s*<Badge variant="success"/);
    expect(laporan).toContain("Angka layar = angka PDF");
  });

  it("uses a 2-column mobile grid for the Laporan tabs and compact KPI sizing", async () => {
    const laporan = await read("app/(app)/laporan/page.tsx");
    expect(laporan).toContain("mobileGrid");
    const segmented = await read("components/shell/segmented.tsx");
    expect(segmented).toContain("grid-cols-2");
    expect(segmented).toContain("min-h-11");
    const kpi = await read("components/shell/kpi.tsx");
    expect(kpi).toContain("clamp(");
    expect(kpi).toContain("whitespace-nowrap");
  });

  it("keeps mobile demo copy untruncated and lets the role switch work", async () => {
    const banner = await read("components/demo-banner.tsx");
    expect(banner).toContain("Mode demo: data sementara");
    expect(banner).not.toContain("truncate");
    expect(banner).toContain('name="role"');
    expect(banner).toContain('value="bendahara"');
    expect(banner).toContain('value="ketua_rt"');
  });
});

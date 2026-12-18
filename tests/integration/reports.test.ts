import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDemoDeps, resetDemoStore } from "@/lib/demo/sheets";
import type { SheetServiceDeps } from "@/lib/sheets/service";
import { getReportData } from "@/lib/sheets/service";
import { reportPdfBlockReason } from "@/lib/domain/reports";
import { LEGACY_RECAP_CACHE_KEY } from "@/lib/sheets/repositories";
import { FakeSpreadsheet } from "../helpers/fake-sheets";
import {
  BOOK_DANSOS,
  BOOK_RT,
  createHarness,
  seedSpreadsheet,
  testId,
} from "../helpers/sheets-fixture";

const KK_01 = testId("kk-01");
const KK_03 = testId("kk-03");
const KK_07 = testId("kk-07");
const KK_18 = testId("kk-18");

function richFake(): FakeSpreadsheet {
  const fake = new FakeSpreadsheet(seedSpreadsheet());
  const kasRt = fake.sheets.get("KAS RT")!;
  kasRt.rows.push([
    "15/02/2026",
    "Beli ATK",
    0,
    100000,
    12333800,
    "",
  ]);
  const kk = fake.sheets.get("KK")!;
  kk.rows.push(
    [KK_01, "01", "Budi Santoso", "TRUE", "2024-01-01"],
    [KK_03, "03", "Siti Aminah", "TRUE", "2024-01-01"],
    [KK_07, "07", "Agus Wijaya", "TRUE", "2024-02-01"],
    [KK_18, "18", "Rudi Hartono", "FALSE", "2023-06-01"],
  );
  const tarif = fake.sheets.get("TARIF")!;
  tarif.rows.push([testId("rate-2026"), 2026, "2026-01-01", 65000, 57000, 5000, 3000]);
  const iuran = fake.sheets.get("IURAN")!;
  iuran.rows.push(
    [testId("iuran-1"), "KT-202612-0001", KK_01, "05/12/2026", 2026, 12, 65000, testId("rate-2026"), "bendahara@example.com"],
    [testId("iuran-2"), "KT-202612-0002", KK_03, "06/12/2026", 2026, 12, 65000, testId("rate-2026"), "bendahara@example.com"],
    [testId("iuran-3"), "KT-202601-0001", KK_07, "05/01/2026", 2026, 1, 65000, testId("rate-2026"), "bendahara@example.com"],
  );
  const legacy = fake.sheets.get("REKAP_LEGACY")!;
  legacy.rows.push([2026, 1, 2, 130000, 114000, 10000, 6000]);
  // Real go-live boundary: Jan–Nov from REKAP_LEGACY, December from IURAN.
  fake.sheets.get("PENGATURAN")!.rows[1] = ["mulai_catat_per_kk", "2026-12-01"];
  return fake;
}

function legacyReads(fake: FakeSpreadsheet): number {
  return fake.calls.filter(
    (call) =>
      call.method === "GET" && call.range === "'REKAP_LEGACY'!A2:G",
  ).length;
}

afterEach(() => {
  resetDemoStore();
});

describe("report service with the shared cache (ADR 0003, 0038)", () => {
  it("builds the Buku Kas report for the selected book and period", async () => {
    const harness = createHarness(richFake());
    const yearly = await getReportData(harness.deps, {
      laporan: "buku-kas",
      periode: "tahunan",
      tahun: "2026",
    });
    expect(yearly.query.bookId).toBe(BOOK_RT);
    expect(yearly.selectedBook?.name).toBe("Kas RT");
    expect(yearly.report.kind).toBe("buku-kas");
    if (yearly.report.kind !== "buku-kas") throw new Error("wrong kind");
    expect(yearly.report.openingBalance).toBe(0);
    expect(yearly.report.totalIn).toBe(7246800 + 5187000);
    expect(yearly.report.totalOut).toBe(100000);
    expect(yearly.report.closingBalance).toBe(12333800);
    expect(yearly.report.transactions).toHaveLength(3);

    const feb = await getReportData(harness.deps, {
      laporan: "buku-kas",
      periode: "bulanan",
      tahun: "2026",
      bulan: "2",
    });
    if (feb.report.kind !== "buku-kas") throw new Error("wrong kind");
    expect(feb.report.openingBalance).toBe(12433800);
    expect(feb.report.totalIn).toBe(0);
    expect(feb.report.totalOut).toBe(100000);
    expect(feb.report.closingBalance).toBe(12333800);
    expect(feb.report.transactions.map((row) => row.description)).toEqual([
      "Beli ATK",
    ]);

    const dansos = await getReportData(harness.deps, {
      laporan: "buku-kas",
      buku: BOOK_DANSOS,
    });
    if (dansos.report.kind !== "buku-kas") throw new Error("wrong kind");
    expect(dansos.selectedBook?.id).toBe(BOOK_DANSOS);
    expect(dansos.report.closingBalance).toBe(10568000);

    // Unknown book id falls back to the active first book, not an error.
    const fallback = await getReportData(harness.deps, {
      laporan: "buku-kas",
      buku: "tidak-ada",
    });
    expect(fallback.query.bookId).toBe(BOOK_RT);
  });

  it("builds Rekap Iuran Bulanan across both eras from the service", async () => {
    const harness = createHarness(richFake());
    const data = await getReportData(harness.deps, {
      laporan: "rekap-iuran",
      periode: "tahunan",
      tahun: "2026",
    });
    if (data.report.kind !== "rekap-iuran") throw new Error("wrong kind");
    expect(data.report.activeHouseholds).toBe(3);
    expect(data.report.recordingStartsOn).toBe("2026-12-01");
    expect(data.report.rows).toHaveLength(12);
    expect(data.report.rows[0]).toMatchObject({
      source: "REKAP_LEGACY",
      payerCount: 2,
      target: 195000,
      collected: 130000,
      variance: -65000,
      kasRt: 114000,
      dansos: 10000,
      seventeen: 6000,
    });
    expect(data.report.rows[1]).toMatchObject({
      source: "REKAP_LEGACY",
      missingData: true,
      collected: null,
    });
    expect(data.report.rows[11]).toMatchObject({
      source: "IURAN",
      payerCount: 2,
      target: 195000,
      collected: 130000,
      variance: -65000,
      kasRt: 114000,
      dansos: 10000,
      seventeen: 6000,
    });
    expect(data.report.missingLegacyPeriods).toHaveLength(10);
  });

  it("builds Tunggakan from getArrears using the period end year", async () => {
    const harness = createHarness(richFake());
    harness.setNow("2027-01-15");

    const yearly = await getReportData(harness.deps, {
      laporan: "tunggakan",
      periode: "tahunan",
      tahun: "2026",
    });
    if (yearly.report.kind !== "tunggakan") throw new Error("wrong kind");
    expect(yearly.report.year).toBe(2026);
    expect(yearly.report.entries.map((entry) => entry.household.houseNo)).toEqual([
      "7",
    ]);
    expect(yearly.report.totalArrears).toBe(65000);
    expect(yearly.report.unpaidCount).toBe(1);
    expect(yearly.report.recordingStartsOn).toBe("2026-12-01");

    // Range ending June 2026 still reports calendar year 2026.
    const range = await getReportData(harness.deps, {
      laporan: "tunggakan",
      periode: "rentang",
      dari: "2025-07-01",
      sampai: "2026-06-30",
    });
    if (range.report.kind !== "tunggakan") throw new Error("wrong kind");
    expect(range.report.year).toBe(2026);
    expect(range.report.period.label).toBe("01/07/2025 - 30/06/2026");
  });

  it("builds Konsolidasi for the period end date across every book", async () => {
    const harness = createHarness(richFake());
    const data = await getReportData(harness.deps, {
      laporan: "konsolidasi",
      periode: "bulanan",
      tahun: "2026",
      bulan: "2",
    });
    if (data.report.kind !== "konsolidasi") throw new Error("wrong kind");
    expect(data.report.asOf).toBe("2026-02-28");
    expect(data.report.rows.map((row) => row.book.name)).toEqual([
      "Kas RT",
      "Kas DANSOS",
      "Kas 17-an",
    ]);
    expect(data.report.rows.map((row) => row.balance)).toEqual([
      12333800, 10568000, 1242000,
    ]);
    expect(data.report.total).toBe(12333800 + 10568000 + 1242000);
    expect(data.report.hasIntegrityIssue).toBe(false);

    const earlier = await getReportData(harness.deps, {
      laporan: "konsolidasi",
      periode: "tahunan",
      tahun: "2025",
    });
    if (earlier.report.kind !== "konsolidasi") throw new Error("wrong kind");
    expect(earlier.report.asOf).toBe("2025-12-31");
    expect(earlier.report.total).toBe(0);
    expect(earlier.report.rows.every((row) => row.balance === 0)).toBe(true);
  });

  it("is read-only: no lock, append, update or AUDIT calls", async () => {
    const harness = createHarness(richFake());
    for (const laporan of [
      "buku-kas",
      "rekap-iuran",
      "tunggakan",
      "konsolidasi",
    ]) {
      await getReportData(harness.deps, { laporan, tahun: "2026" });
    }
    const mutations = harness.timeline.filter((entry) =>
      /^(api:append|api:update|api:clear|api:batchUpdate|lock:)/.test(entry),
    );
    expect(mutations).toEqual([]);
    const auditReads = harness.fake.calls.filter((call) =>
      (call.range ?? "").startsWith("'AUDIT'"),
    );
    expect(auditReads).toEqual([]);
  });

  it("reports broken chains and blank rows so the PDF is refused", async () => {
    const brokenFake = richFake();
    brokenFake.sheets.get("KAS RT")!.rows[3][4] = 9999999;
    const brokenHarness = createHarness(brokenFake);
    const broken = await getReportData(brokenHarness.deps, {
      laporan: "buku-kas",
    });
    if (broken.report.kind !== "buku-kas") throw new Error("wrong kind");
    expect(broken.report.hasIntegrityIssue).toBe(true);
    expect(broken.report.broken?.rowNumber).toBe(4);
    expect(reportPdfBlockReason(broken.report)?.code).toBe("ledger_broken");

    const consolidationBroken = await getReportData(brokenHarness.deps, {
      laporan: "konsolidasi",
    });
    expect(reportPdfBlockReason(consolidationBroken.report)?.code).toBe(
      "ledger_broken",
    );
  });

  it("flags a blank row in the ledger through findRowGap", async () => {
    const gapFake = richFake();
    // Clearing row 2 leaves the first data row at row 3: a gap, not a chain break.
    gapFake.sheets.get("KAS RT")!.rows[1] = [];
    const harness = createHarness(gapFake);
    const data = await getReportData(harness.deps, { laporan: "buku-kas" });
    if (data.report.kind !== "buku-kas") throw new Error("wrong kind");
    expect(data.report.blankRow).toBe(2);
    expect(data.report.broken).toBeNull();
    expect(data.report.hasIntegrityIssue).toBe(true);
    expect(reportPdfBlockReason(data.report)?.code).toBe("ledger_blank_row");
  });
});

describe("REKAP_LEGACY repository and cache (ADR 0038)", () => {
  it("coalesces concurrent reads with its own cache key", async () => {
    const harness = createHarness(richFake());
    const results = await Promise.all(
      Array.from({ length: 10 }, () => harness.deps.legacyRecaps.list()),
    );
    expect(results).toHaveLength(10);
    expect(results[0]).toHaveLength(1);
    expect(results[0][0]).toMatchObject({
      year: 2026,
      month: 1,
      payerCount: 2,
      total: 130000,
    });
    expect(legacyReads(harness.fake)).toBe(1);
    expect(harness.cache.get(LEGACY_RECAP_CACHE_KEY)).toEqual(results[0]);

    // Warm cache: no extra Sheets read.
    await harness.deps.legacyRecaps.list();
    expect(legacyReads(harness.fake)).toBe(1);

    harness.deps.legacyRecaps.invalidate();
    await harness.deps.legacyRecaps.list();
    expect(legacyReads(harness.fake)).toBe(2);
  });

  it("parallel recap requests read REKAP_LEGACY once and IURAN once", async () => {
    const harness = createHarness(richFake());
    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        getReportData(harness.deps, {
          laporan: "rekap-iuran",
          tahun: "2026",
        }),
      ),
    );
    expect(responses).toHaveLength(10);
    expect(legacyReads(harness.fake)).toBe(1);
    const iuranReads = harness.fake.calls.filter(
      (call) => call.method === "GET" && call.range === "'IURAN'!A2:I",
    );
    expect(iuranReads).toHaveLength(1);
  });
});

describe("demo seed shows both recap eras", () => {
  const NOW = new Date("2026-12-18T03:00:00.000Z");

  beforeEach(() => {
    resetDemoStore();
  });

  it("seeds REKAP_LEGACY Jan–Jun and uses IURAN from July (demo boundary)", async () => {
    const deps: SheetServiceDeps = { ...getDemoDeps(), now: () => NOW };
    const data = await getReportData(deps, {
      laporan: "rekap-iuran",
      tahun: "2026",
    });
    if (data.report.kind !== "rekap-iuran") throw new Error("wrong kind");
    expect(data.report.recordingStartsOn).toBe("2026-07-01");
    expect(data.report.rows).toHaveLength(12);
    expect(data.report.rows[0]).toMatchObject({
      source: "REKAP_LEGACY",
      payerCount: 3,
      collected: 195000,
      target: 4 * 65000,
    });
    expect(data.report.rows[5]).toMatchObject({
      source: "REKAP_LEGACY",
      payerCount: 2,
      collected: 130000,
    });
    expect(data.report.rows[6]).toMatchObject({
      source: "IURAN",
      payerCount: 0,
      collected: 0,
      target: 4 * 65000,
      variance: -260000,
    });
    expect(data.report.missingLegacyPeriods).toEqual([]);
  });

  it("demo reports work for all four tabs without throwing", async () => {
    const deps: SheetServiceDeps = { ...getDemoDeps(), now: () => NOW };
    for (const laporan of [
      "buku-kas",
      "rekap-iuran",
      "tunggakan",
      "konsolidasi",
    ]) {
      const data = await getReportData(deps, { laporan });
      expect(data.report.kind).toBe(laporan);
      expect(reportPdfBlockReason(data.report)).toBeNull();
    }
  });
});

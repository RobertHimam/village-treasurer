import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDemoDeps, resetDemoStore } from "@/lib/demo/sheets";
import { todayISO } from "@/lib/domain/date";
import { periodKey, rateForPeriod } from "@/lib/domain/dues";
import { formatRupiah } from "@/lib/domain/money";
import type { DuesPaymentDraft } from "@/lib/domain/types";
import {
  createDuesPayment,
  getArrears,
  getReceipt,
  listDuesRows,
  listRates,
  listReceipts,
} from "@/lib/sheets/service";

const ACTOR = { email: "bendahara@demo.local", role: "bendahara" as const };
const RATE_2026_ID = "f0000000-0000-4000-8000-000000000001";
const KK_BUDI = "c0000000-0000-4000-8000-000000000001";
const KK_SITI = "c0000000-0000-4000-8000-000000000002";

/** Periods of 2026 that are already over as of `today`. */
function pastMonthsOf2026(today: string): number[] {
  const nowKey = periodKey(Number(today.slice(0, 4)), Number(today.slice(5, 7)));
  return Array.from({ length: 12 }, (_, index) => index + 1).filter(
    (month) => periodKey(2026, month) < nowKey,
  );
}

/** The month before `today`; always a period that has already started. */
function previousPeriod(today: string): { year: number; month: number } {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return month === 1
    ? { year: year - 1, month: 12 }
    : { year, month: month - 1 };
}

beforeEach(() => {
  resetDemoStore();
});

afterEach(() => {
  resetDemoStore();
});

describe("demo store seeds Phase 2 data", () => {
  it("seeds the 2026 rate: 65.000 = 57.000 + 5.000 + 3.000", async () => {
    const rates = await listRates(getDemoDeps());
    expect(rates).toHaveLength(1);
    expect(rates[0]).toMatchObject({
      id: RATE_2026_ID,
      year: 2026,
      effectiveFrom: "2026-01-01",
      total: 65000,
      kasRt: 57000,
      dansos: 5000,
      seventeen: 3000,
    });
  });

  it("seeds one sample receipt that can be reopened", async () => {
    const receipts = await listReceipts(getDemoDeps());
    expect(receipts).toHaveLength(1);

    const receipt = await getReceipt(getDemoDeps(), "KT-202607-0001");
    expect(receipt.household.headName).toBe("Budi Santoso");
    expect(receipt.date).toBe("2026-07-05");
    expect(receipt.periods.map((period) => period.month)).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    expect(receipt.total).toBe(390000);
    expect(receipt.split).toEqual({
      kasRt: 342000,
      dansos: 30000,
      seventeen: 18000,
    });

    // The three books carry the matching income rows.
    const rt = await getDemoDeps().ledgers.read("KAS RT", { fresh: true });
    expect(rt.broken).toBeNull();
    expect(rt.rows).toHaveLength(11);
    expect(rt.rows.at(-1)).toMatchObject({ amountIn: 57000, balance: 11650800 });
    expect(rt.rows.at(-1)?.description).toContain("KT-202607-0001");
  });
});

describe("demo arrears", () => {
  it("lists only months from the per-KK recording boundary (PRD §5.4)", async () => {
    const today = todayISO();
    const past = pastMonthsOf2026(today);
    const paidByBudi = new Set([1, 2, 3, 4, 5, 6]);
    // The demo starts per-KK recording on 2026-07-01: Jan–Jun are aggregates
    // from the old sheet and must never be billed as unpaid.
    const recorded = past.filter((month) => month >= 7);
    const budiUnpaid = recorded.filter((month) => !paidByBudi.has(month));
    const othersUnpaid = recorded;

    const view = await getArrears(getDemoDeps(), 2026);
    expect(view.recordingStartsOn).toBe("2026-07-01");
    const expectedCount =
      (budiUnpaid.length > 0 ? 1 : 0) + (othersUnpaid.length > 0 ? 3 : 0);
    expect(view.entries).toHaveLength(expectedCount);
    expect(view.missingRates).toHaveLength(0);

    const byId = new Map(
      view.entries.map((entry) => [entry.household.id, entry]),
    );
    expect(byId.get(KK_BUDI)?.unpaid.map((item) => item.month)).toEqual(
      budiUnpaid,
    );
    expect(byId.get(KK_BUDI)?.total).toBe(budiUnpaid.length * 65000);
    expect(byId.get(KK_SITI)?.total).toBe(othersUnpaid.length * 65000);
    expect(byId.get(KK_SITI)?.total).toBeGreaterThanOrEqual(
      byId.get(KK_BUDI)?.total ?? 0,
    );

    // The inactive household is never collected.
    expect(byId.has("c0000000-0000-4000-8000-000000000005")).toBe(false);

    // Sorted by the oldest unpaid period, then house number.
    const oldestKeys = view.entries.map((entry) =>
      periodKey(entry.oldest!.year, entry.oldest!.month),
    );
    expect(oldestKeys).toEqual([...oldestKeys].sort((a, b) => a - b));

    const budiMatrix = view.matrix.find(
      (row) => row.household.id === KK_BUDI,
    );
    for (const month of [1, 2, 3, 4, 5, 6]) {
      expect(budiMatrix?.cells[month - 1]).toEqual({
        month,
        state: "paid",
      });
    }
    // Before July, a KK that never paid shows "not_recorded", not "unpaid".
    const sitiMatrix = view.matrix.find(
      (row) => row.household.id === KK_SITI,
    );
    for (const month of [1, 2, 3, 4, 5, 6]) {
      expect(sitiMatrix?.cells[month - 1]).toEqual({
        month,
        state: "not_recorded",
      });
    }
    for (const month of budiUnpaid) {
      expect(budiMatrix?.cells[month - 1]).toEqual({
        month,
        state: "unpaid",
      });
    }
    expect(budiMatrix?.cells[11]).toEqual({
      month: 12,
      state: past.includes(12) ? "unpaid" : "not_due",
    });
  });
});

describe("demo payment without any credentials", () => {
  it("records a payment and updates all three books", async () => {
    const deps = getDemoDeps();
    const today = todayISO();
    const period = previousPeriod(today);
    const rate = rateForPeriod(await listRates(deps), period.year, period.month);
    expect(rate).not.toBeNull();

    const draft: DuesPaymentDraft = {
      id: crypto.randomUUID(),
      householdId: KK_SITI,
      date: today,
      periods: [period],
      amount: rate!.total,
    };
    const before = {
      rt: await deps.ledgers.read("KAS RT", { fresh: true }),
      dansos: await deps.ledgers.read("KAS DANSOS", { fresh: true }),
      seventeen: await deps.ledgers.read("KAS 17 AGUSTUS", { fresh: true }),
    };

    const result = await createDuesPayment(deps, ACTOR, draft);

    expect(result.receiptNo).toMatch(/^KT-\d{6}-\d{4}$/);
    expect(await listReceipts(deps)).toHaveLength(2);
    expect(await listDuesRows(deps)).toHaveLength(7);

    const rt = await deps.ledgers.read("KAS RT", { fresh: true });
    expect(rt.broken).toBeNull();
    expect(rt.rows).toHaveLength(before.rt.rows.length + 1);
    expect(rt.rows.at(-1)).toMatchObject({
      amountIn: 57000,
      balance: (before.rt.rows.at(-1)?.balance ?? 0) + 57000,
    });
    expect(rt.rows.at(-1)?.description).toContain(result.receiptNo);

    const dansos = await deps.ledgers.read("KAS DANSOS", { fresh: true });
    expect(dansos.rows.at(-1)).toMatchObject({
      amountIn: 5000,
      balance: (before.dansos.rows.at(-1)?.balance ?? 0) + 5000,
    });

    const seventeen = await deps.ledgers.read("KAS 17 AGUSTUS", {
      fresh: true,
    });
    expect(seventeen.rows.at(-1)).toMatchObject({
      amountIn: 3000,
      balance: (before.seventeen.rows.at(-1)?.balance ?? 0) + 3000,
    });

    const receipt = await getReceipt(deps, result.receiptNo);
    expect(receipt.total).toBe(65000);
    expect(formatRupiah(receipt.total)).toBe(formatRupiah(rate!.total));
    expect(receipt.recordedBy).toBe(ACTOR.email);
  });

  it("refuses to pay a period twice for the same KK", async () => {
    const deps = getDemoDeps();
    const today = todayISO();
    const period = previousPeriod(today);

    const first = await createDuesPayment(deps, ACTOR, {
      id: crypto.randomUUID(),
      householdId: KK_SITI,
      date: today,
      periods: [period],
      amount: 65000,
    });
    expect(first.receiptNo).toMatch(/^KT-\d{6}-\d{4}$/);

    await expect(
      createDuesPayment(deps, ACTOR, {
        id: crypto.randomUUID(),
        householdId: KK_SITI,
        date: today,
        periods: [period],
        amount: 65000,
      }),
    ).rejects.toThrow(/sudah dibayar/);
    expect(await listDuesRows(deps)).toHaveLength(7);
  });
});

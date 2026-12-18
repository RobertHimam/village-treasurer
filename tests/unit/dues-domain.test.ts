import { describe, expect, it } from "vitest";
import {
  buildReceipts,
  deriveArrears,
  isFuturePeriod,
  isPastPeriod,
  isReceiptNumber,
  nextReceiptSequence,
  periodCode,
  rateForPeriod,
  receiptNumber,
  receiptPrefix,
  resolvePeriods,
  resolveRecordingStart,
  splitOf,
  totalOf,
  type DuesRow,
  type Rate,
} from "@/lib/domain/dues";
import type { Household } from "@/lib/domain/types";
import { validateDuesDraft, validateRateInput } from "@/lib/domain/validation";

const RATE_JAN: Rate = {
  id: "r1",
  year: 2026,
  effectiveFrom: "2026-01-01",
  total: 65000,
  kasRt: 57000,
  dansos: 5000,
  seventeen: 3000,
};

const RATE_JUL: Rate = {
  id: "r2",
  year: 2026,
  effectiveFrom: "2026-07-01",
  total: 70000,
  kasRt: 61000,
  dansos: 6000,
  seventeen: 3000,
};

const RATES = [RATE_JAN, RATE_JUL];

const KK: Household = {
  id: "k1",
  houseNo: "01",
  headName: "Budi Santoso",
  active: true,
  joinedOn: "2024-01-01",
};

function duesRow(overrides: Partial<DuesRow> = {}): DuesRow {
  return {
    id: crypto.randomUUID(),
    receiptNo: "KT-202612-0001",
    householdId: "k1",
    date: "2026-12-02",
    year: 2026,
    month: 10,
    amount: 65000,
    rateId: "r1",
    recordedBy: "bendahara@example.com",
    rowNumber: 2,
    ...overrides,
  };
}

describe("rate selection per period (ADR 0007)", () => {
  it("uses the latest rate whose effective date is on or before the period", () => {
    expect(rateForPeriod(RATES, 2026, 6)?.id).toBe("r1");
    // The new rate applies from the first period starting on its date.
    expect(rateForPeriod(RATES, 2026, 7)?.id).toBe("r2");
    expect(rateForPeriod(RATES, 2026, 12)?.id).toBe("r2");
  });

  it("returns null before the first rate exists", () => {
    expect(rateForPeriod(RATES, 2025, 12)).toBeNull();
    expect(rateForPeriod([], 2026, 5)).toBeNull();
  });

  it("does not depend on the order rows were appended", () => {
    expect(rateForPeriod([RATE_JUL, RATE_JAN], 2026, 8)?.id).toBe("r2");
  });

  it("totals and splits the resolved periods exactly", () => {
    const resolved = resolvePeriods(RATES, [
      { year: 2026, month: 5 },
      { year: 2026, month: 8 },
    ]);
    expect(totalOf(resolved)).toBe(135000);
    expect(splitOf(resolved)).toEqual({
      kasRt: 118000,
      dansos: 11000,
      seventeen: 6000,
    });
  });
});

describe("period boundaries", () => {
  const today = "2026-12-02";

  it("treats completed months as past and the running month as not past", () => {
    expect(isPastPeriod({ year: 2026, month: 11 }, today)).toBe(true);
    expect(isPastPeriod({ year: 2026, month: 12 }, today)).toBe(false);
    expect(isFuturePeriod({ year: 2027, month: 1 }, today)).toBe(true);
    expect(isFuturePeriod({ year: 2026, month: 12 }, today)).toBe(false);
  });

  it("builds a stable period code", () => {
    expect(periodCode(2026, 3)).toBe("2026-03");
  });
});

describe("receipt numbers (ADR 0010)", () => {
  it("derives the prefix from the payment date", () => {
    expect(receiptPrefix("2026-12-02")).toBe("KT-202612-");
    expect(receiptNumber("2026-12-02", 1)).toBe("KT-202612-0001");
    expect(receiptNumber("2026-12-02", 42)).toBe("KT-202612-0042");
  });

  it("takes the next free sequence for that month only", () => {
    const existing = [
      "KT-202612-0001",
      "KT-202612-0007",
      "KT-202611-0009",
      "KT-202612-XYZ1",
      "bukan-kuitansi",
    ];
    expect(nextReceiptSequence(existing, "KT-202612-")).toBe(8);
    expect(nextReceiptSequence(existing, "KT-202611-")).toBe(10);
    expect(nextReceiptSequence([], "KT-202612-")).toBe(1);
  });

  it("recognises only the canonical shape", () => {
    expect(isReceiptNumber("KT-202612-0001")).toBe(true);
    expect(isReceiptNumber("kt202612-0001")).toBe(false);
    expect(isReceiptNumber("KT-202612-01")).toBe(false);
    expect(isReceiptNumber("")).toBe(false);
  });
});

describe("payment validation (ADR 0010)", () => {
  const rules = {
    today: "2026-12-02",
    household: KK,
    rates: RATES,
    paidPeriods: new Set(["2026-09"]),
  };
  const draft = {
    id: crypto.randomUUID(),
    householdId: "k1",
    date: "2026-12-02",
    periods: [
      { year: 2026, month: 10 },
      { year: 2026, month: 11 },
    ],
    // Both periods fall under the July rate (70.000 each).
    amount: 140000,
  };

  it("accepts a past date, due periods and the exact total", () => {
    expect(validateDuesDraft(draft, rules)).toEqual({});
  });

  it("accepts the month in progress — iuran is paid at the start of a month", () => {
    const errors = validateDuesDraft(
      { ...draft, periods: [{ year: 2026, month: 12 }], amount: 70000 },
      rules,
    );
    expect(errors.periods).toBeUndefined();
    expect(errors.amount).toBeUndefined();
  });

  it("rejects an amount that is short or over the period rates", () => {
    expect(
      validateDuesDraft({ ...draft, amount: 139999 }, rules).amount,
    ).toContain("Rp 140.000");
    expect(validateDuesDraft({ ...draft, amount: 140001 }, rules).amount).toContain(
      "Rp 140.000",
    );
  });

  it("rejects a payment date in the future", () => {
    expect(
      validateDuesDraft({ ...draft, date: "2026-12-03" }, rules).date,
    ).toContain("tidak boleh melebihi hari ini");
  });

  it("rejects a period that has not fallen due yet", () => {
    const errors = validateDuesDraft(
      { ...draft, periods: [{ year: 2027, month: 1 }] },
      rules,
    );
    expect(errors.periods).toContain("belum jatuh tempo");
  });

  it("rejects a period the KK already paid", () => {
    const errors = validateDuesDraft(
      { ...draft, periods: [{ year: 2026, month: 9 }] },
      rules,
    );
    expect(errors.periods).toContain("sudah dibayar");
  });

  it("rejects a period with no rate", () => {
    const errors = validateDuesDraft(
      { ...draft, periods: [{ year: 2024, month: 5 }] },
      rules,
    );
    expect(errors.periods).toContain("Belum ada tarif");
  });

  it("rejects an empty selection and a repeated period", () => {
    expect(validateDuesDraft({ ...draft, periods: [] }, rules).periods).toContain(
      "minimal satu",
    );
    expect(
      validateDuesDraft(
        {
          ...draft,
          periods: [
            { year: 2026, month: 10 },
            { year: 2026, month: 10 },
          ],
        },
        rules,
      ).periods,
    ).toContain("dipilih dua kali");
  });

  it("rejects an inactive KK", () => {
    const errors = validateDuesDraft(draft, {
      ...rules,
      household: { ...KK, active: false },
    });
    expect(errors.householdId).toContain("nonaktif");
  });

  it("rejects a period before the month the KK joined", () => {
    // KK joined on 1 May 2026: April is not their duty, May is (P1-3).
    const joined = { ...KK, joinedOn: "2026-05-01" };
    const errors = validateDuesDraft(
      { ...draft, periods: [{ year: 2026, month: 4 }], amount: 65000 },
      { ...rules, household: joined },
    );
    expect(errors.periods).toContain("sebelum KK ini bergabung");
    expect(errors.periods).toContain("01/05/2026");

    expect(
      validateDuesDraft(
        { ...draft, periods: [{ year: 2026, month: 5 }], amount: 65000 },
        { ...rules, household: joined },
      ).periods,
    ).toBeUndefined();
  });

  it("rejects a mid-year join that ticks an earlier month", () => {
    const joined = { ...KK, joinedOn: "2026-10-15" };
    const errors = validateDuesDraft(
      {
        ...draft,
        periods: [
          { year: 2026, month: 9 },
          { year: 2026, month: 10 },
        ],
        amount: 140000,
      },
      { ...rules, household: joined },
    );
    expect(errors.periods).toContain("15/10/2026");
  });

  it("rejects a period before per-KK recording started", () => {
    const errors = validateDuesDraft(
      { ...draft, periods: [{ year: 2026, month: 6 }], amount: 65000 },
      { ...rules, recordingStartsOn: "2026-07-01" },
    );
    expect(errors.periods).toContain("sebelum pencatatan per KK dimulai");
    expect(errors.periods).toContain("07/2026");

    expect(
      validateDuesDraft(
        { ...draft, periods: [{ year: 2026, month: 7 }], amount: 70000 },
        { ...rules, recordingStartsOn: "2026-07-01" },
      ).periods,
    ).toBeUndefined();
  });
});

describe("rate validation (ADR 0007)", () => {
  const input = {
    year: 2027,
    effectiveFrom: "2027-01-01",
    total: 70000,
    kasRt: 61000,
    dansos: 6000,
    seventeen: 3000,
  };

  it("accepts a new row whose parts add up", () => {
    expect(validateRateInput(input, { existing: RATES })).toEqual({});
  });

  it("requires the three parts to equal the total", () => {
    const errors = validateRateInput(
      { ...input, total: 75000 },
      { existing: RATES },
    );
    expect(errors.total).toContain("Rp 70.000");
  });

  it("rejects a part that is not a positive whole rupiah", () => {
    const errors = validateRateInput(
      { ...input, dansos: 0 },
      { existing: RATES },
    );
    expect(errors.dansos).toContain("lebih dari 0");
    expect(errors.effectiveFrom).toBeUndefined();
  });

  it("refuses two rows with the same effective date", () => {
    const errors = validateRateInput(
      { ...input, effectiveFrom: "2026-01-01", year: 2026 },
      { existing: RATES },
    );
    expect(errors.effectiveFrom).toContain("Sudah ada tarif");
  });

  it("rejects an implausible year", () => {
    expect(validateRateInput({ ...input, year: 30 }, { existing: [] }).year).toContain(
      "2000 dan 2100",
    );
  });
});

describe("receipt building", () => {
  const households = [KK];
  const rows = [
    duesRow({ receiptNo: "KT-202612-0001", month: 10, date: "2026-12-02" }),
    duesRow({ receiptNo: "KT-202612-0001", month: 11, date: "2026-12-02" }),
    duesRow({
      receiptNo: "KT-202611-0005",
      month: 9,
      date: "2026-11-05",
      amount: 65000,
    }),
  ];

  it("groups rows of one payment and sums them", () => {
    const receipts = buildReceipts(rows, households, RATES);
    expect(receipts).toHaveLength(2);
    const newest = receipts[0];
    expect(newest.number).toBe("KT-202612-0001");
    expect(newest.total).toBe(130000);
    expect(newest.periods.map((period) => period.month)).toEqual([10, 11]);
    expect(newest.split).toEqual({
      kasRt: 114000,
      dansos: 10000,
      seventeen: 6000,
    });
    expect(newest.household.headName).toBe("Budi Santoso");
  });

  it("can be filtered to one KK", () => {
    const other = duesRow({
      householdId: "k2",
      receiptNo: "KT-202612-0009",
      date: "2026-12-02",
    });
    const only = buildReceipts([...rows, other], households, RATES, "k1");
    expect(only).toHaveLength(2);
    expect(only.every((item) => item.household.id === "k1")).toBe(true);
  });
});

describe("arrears derivation (ADR 0011)", () => {
  const households: Household[] = [
    KK,
    { id: "k2", houseNo: "03", headName: "Siti Aminah", active: true, joinedOn: "2024-01-01" },
    { id: "k3", houseNo: "07", headName: "Pindah", active: false, joinedOn: "2023-01-01" },
    {
      id: "k4",
      houseNo: "12",
      headName: "Baru Datang",
      active: true,
      joinedOn: "2026-05-01",
    },
  ];

  // k1 settled January–June 2026 under the first rate.
  const payments = Array.from({ length: 6 }, (_, index) =>
    duesRow({
      householdId: "k1",
      month: index + 1,
      amount: 65000,
      rateId: "r1",
      receiptNo: "KT-202607-0001",
      date: "2026-07-05",
    }),
  );

  it("counts only past periods, at each period's own rate", () => {
    const view = deriveArrears({
      households,
      rates: RATES,
      payments,
      today: "2026-12-02",
      year: 2026,
      // Recording started before 2026, so the whole year counts here.
      recordingStartsOn: "2024-01-01",
    });

    const byId = new Map(view.entries.map((entry) => [entry.household.id, entry]));

    // k1: July onwards are unpaid, valued at the July rate (70.000).
    expect(byId.get("k1")?.unpaid.map((item) => item.month)).toEqual([
      7, 8, 9, 10, 11,
    ]);
    expect(byId.get("k1")?.total).toBe(350000);

    // k2 never paid: mixed rates, oldest period first.
    expect(byId.get("k2")?.total).toBe(390000 + 350000);
    expect(byId.get("k2")?.oldest).toEqual({ year: 2026, month: 1 });

    // k4 joined in May: earlier months are not their duty.
    expect(byId.get("k4")?.unpaid.map((item) => item.month)).toEqual([
      5, 6, 7, 8, 9, 10, 11,
    ]);
    expect(byId.get("k4")?.total).toBe(130000 + 350000);

    // Inactive KK are not collected.
    expect(byId.has("k3")).toBe(false);

    // Sorted by the oldest unpaid period, then house number.
    expect(view.entries.map((entry) => entry.household.id)).toEqual([
      "k2",
      "k4",
      "k1",
    ]);

    // The running month is not arrears yet.
    const k1Matrix = view.matrix.find((row) => row.household.id === "k1");
    expect(k1Matrix?.cells[10]).toEqual({ month: 11, state: "unpaid" });
    expect(k1Matrix?.cells[11]).toEqual({ month: 12, state: "not_due" });
    expect(k1Matrix?.cells.slice(0, 6)).toEqual(
      [1, 2, 3, 4, 5, 6].map((month) => ({ month, state: "paid" })),
    );
    expect(k1Matrix?.cells[3]).toEqual({ month: 4, state: "paid" });
  });

  it("reports months before per-KK recording as not recorded, never unpaid", () => {
    // Go-live in the middle of the year (PRD §5.4, P1-1).
    const view = deriveArrears({
      households,
      rates: RATES,
      payments: [],
      today: "2026-12-02",
      year: 2026,
      recordingStartsOn: "2026-07-01",
    });

    const byId = new Map(view.entries.map((entry) => [entry.household.id, entry]));
    // No entry may charge January–June: the old sheet recorded aggregates only.
    expect(byId.get("k1")?.unpaid.map((item) => item.month)).toEqual([
      7, 8, 9, 10, 11,
    ]);
    expect(byId.get("k2")?.oldest).toEqual({ year: 2026, month: 7 });
    // k4 joined in May, which is still before the boundary.
    expect(byId.get("k4")?.unpaid.map((item) => item.month)).toEqual([
      7, 8, 9, 10, 11,
    ]);
    expect(view.missingRates).toHaveLength(0);

    const k2Matrix = view.matrix.find((row) => row.household.id === "k2");
    expect(k2Matrix?.cells.slice(0, 6)).toEqual(
      [1, 2, 3, 4, 5, 6].map((month) => ({ month, state: "not_recorded" })),
    );
    expect(k2Matrix?.cells[6]).toEqual({ month: 7, state: "unpaid" });
  });

  it("keeps a payment made before the boundary visible as paid", () => {
    // k1's Jan–Jun rows exist, so those cells stay "paid" even though the
    // boundary says the per-KK era starts in July.
    const view = deriveArrears({
      households,
      rates: RATES,
      payments,
      today: "2026-12-02",
      year: 2026,
      recordingStartsOn: "2026-07-01",
    });
    const k2Matrix = view.matrix.find((row) => row.household.id === "k2");
    expect(k2Matrix?.cells[0]).toEqual({ month: 1, state: "not_recorded" });
    const k1Matrix = view.matrix.find((row) => row.household.id === "k1");
    expect(k1Matrix?.cells[0]).toEqual({ month: 1, state: "paid" });
  });

  it("counts the running month once it has ended", () => {
    const view = deriveArrears({
      households,
      rates: RATES,
      payments,
      today: "2027-01-02",
      year: 2026,
      recordingStartsOn: "2024-01-01",
    });
    const k1 = view.entries.find((entry) => entry.household.id === "k1");
    expect(k1?.unpaid.map((item) => item.month)).toEqual([
      7, 8, 9, 10, 11, 12,
    ]);
    expect(k1?.total).toBe(420000);
  });

  it("reports periods that no rate values yet", () => {
    const view = deriveArrears({
      households,
      rates: RATES,
      payments: [],
      today: "2026-12-02",
      year: 2025,
    });
    expect(view.entries).toHaveLength(0);
    expect(view.missingRates).toHaveLength(12);
    expect(view.matrix[0].cells.every((cell) => cell.state === "unvalued")).toBe(
      true,
    );
  });
});

describe("recording start boundary (PRD §5.4)", () => {
  it("uses a valid configured date", () => {
    expect(
      resolveRecordingStart({ configured: "2026-07-01", today: "2026-12-02" }),
    ).toBe("2026-07-01");
  });

  it("falls back to the current month when the key is absent", () => {
    expect(resolveRecordingStart({ configured: null, today: "2026-12-02" })).toBe(
      "2026-12-01",
    );
    expect(resolveRecordingStart({ configured: "", today: "2026-03-15" })).toBe(
      "2026-03-01",
    );
  });

  it("falls back to the current month for an unusable value", () => {
    for (const configured of ["garbage", "2026-13-01", "31/12/2026", "2026-02-30"]) {
      expect(
        resolveRecordingStart({ configured, today: "2026-12-02" }),
        configured,
      ).toBe("2026-12-01");
    }
  });

  it("rejects an implausible year so the boundary cannot empty arrears", () => {
    for (const configured of ["9999-12-31", "1999-01-01", "0001-01-01"]) {
      expect(
        resolveRecordingStart({ configured, today: "2026-12-02" }),
        configured,
      ).toBe("2026-12-01");
    }
  });
});

import { describe, expect, it } from "vitest";
import {
  derivePublicDues,
  publicDuesYears,
  resolvePublicDuesYear,
  type PublicDuesCellState,
} from "@/lib/domain/public-dues";
import type { DuesRow, Rate } from "@/lib/domain/dues";
import type { Household } from "@/lib/domain/types";

const RATE_JAN: Rate = {
  id: "r1",
  year: 2026,
  effectiveFrom: "2026-01-01",
  total: 65000,
  kasRt: 57000,
  dansos: 5000,
  seventeen: 3000,
};

const RATES = [RATE_JAN];

function household(overrides: Partial<Household> = {}): Household {
  return {
    id: "k1",
    houseNo: "01",
    headName: "Budi Santoso",
    active: true,
    joinedOn: "",
    ...overrides,
  };
}

function payment(overrides: Partial<DuesRow> = {}): DuesRow {
  return {
    id: crypto.randomUUID(),
    receiptNo: "KT-202612-0001",
    householdId: "k1",
    date: "2026-12-02",
    year: 2026,
    month: 1,
    amount: 65000,
    rateId: "r1",
    recordedBy: "bendahara@example.com",
    rowNumber: 2,
    ...overrides,
  };
}

function statesFor(
  view: ReturnType<typeof derivePublicDues>,
  houseNo: string,
): PublicDuesCellState[] {
  const row = view.rows.find((item) => item.houseNo === houseNo);
  if (!row) throw new Error(`row ${houseNo} missing`);
  return row.cells.map((cell) => cell.state);
}

describe("public dues year selector (ADR 0022)", () => {
  it("offers the running year plus years with IURAN rows, newest first", () => {
    const payments = [
      { year: 2024 },
      { year: 2026 },
      { year: 2026 },
      { year: 2025 },
      { year: 0 },
      { year: 2027 },
    ];
    expect(publicDuesYears(payments, 2026)).toEqual([2027, 2026, 2025, 2024]);
  });

  it("always includes the running year even without any payment", () => {
    expect(publicDuesYears([], 2026)).toEqual([2026]);
  });

  it("keeps a valid requested year from the offered years", () => {
    expect(resolvePublicDuesYear("2025", [2026, 2025], 2026)).toBe(2025);
    expect(resolvePublicDuesYear(2025, [2026, 2025], 2026)).toBe(2025);
  });

  it("falls back to the running year for a missing, invalid or unavailable year", () => {
    for (const requested of [
      undefined,
      null,
      "",
      "abc",
      "26",
      "2025",
      "9999",
      2025,
      1999,
    ]) {
      expect(resolvePublicDuesYear(requested, [2026], 2026), String(requested)).toBe(
        2026,
      );
    }
  });
});

describe("public dues monthly status (ADR 0021 & 0024)", () => {
  it("marks an IURAN row as paid even before the recording boundary", () => {
    const view = derivePublicDues({
      households: [household()],
      rates: RATES,
      payments: [payment({ month: 1 }), payment({ month: 6 })],
      today: "2026-12-18",
      year: 2026,
      recordingStartsOn: "2026-07-01",
    });
    const states = statesFor(view, "01");
    expect(states[0]).toBe("paid");
    expect(states[5]).toBe("paid");
    expect(states[1]).toBe("not_recorded");
    expect(states[6]).toBe("unpaid");
    expect(states[11]).toBe("unpaid"); // running month counts as unpaid
  });

  it("marks months after the running month as not due, even without a rate", () => {
    const view = derivePublicDues({
      households: [household()],
      rates: [],
      payments: [],
      today: "2026-12-18",
      year: 2026,
      recordingStartsOn: "2026-01-01",
    });
    const states = statesFor(view, "01");
    expect(states[11]).toBe("unvalued"); // December has no rate
    expect(states[10]).toBe("unvalued");
    expect(view.missingRates).toHaveLength(12);

    const nextYear = derivePublicDues({
      households: [household()],
      rates: [],
      payments: [],
      today: "2026-12-18",
      year: 2027,
      recordingStartsOn: "2026-01-01",
    });
    expect(statesFor(nextYear, "01").every((state) => state === "not_due")).toBe(
      true,
    );
  });

  it("marks months after June as not due for a mid-year today (2026-06-15)", () => {
    const view = derivePublicDues({
      households: [household()],
      rates: RATES,
      payments: [],
      today: "2026-06-15",
      year: 2026,
      recordingStartsOn: "2026-01-01",
    });
    const states = statesFor(view, "01");
    // Jan–Jun (including the running month June) are due and unpaid.
    expect(states.slice(0, 6)).toEqual(Array(6).fill("unpaid"));
    // Jul–Dec are future months.
    expect(states.slice(6)).toEqual(Array(6).fill("not_due"));
    expect(view.missingRates).toHaveLength(0);
  });

  it("keeps an IURAN row in a future month as paid (paid rule wins)", () => {
    const view = derivePublicDues({
      households: [household()],
      rates: RATES,
      payments: [payment({ month: 9 })],
      today: "2026-06-15",
      year: 2026,
      recordingStartsOn: "2026-01-01",
    });
    const states = statesFor(view, "01");
    expect(states[8]).toBe("paid");
    expect(states[9]).toBe("not_due");
    expect(states[6]).toBe("not_due");
  });

  it("marks months before the KK joined as not due, but keeps paid rows visible", () => {
    const view = derivePublicDues({
      households: [household({ joinedOn: "2026-05-01" })],
      rates: RATES,
      payments: [payment({ month: 2 })],
      today: "2026-12-18",
      year: 2026,
      recordingStartsOn: "2026-01-01",
    });
    const states = statesFor(view, "01");
    expect(states[0]).toBe("not_due");
    expect(states[1]).toBe("paid"); // payment wins over the join boundary
    expect(states[3]).toBe("not_due");
    expect(states[4]).toBe("unpaid");
    expect(states[11]).toBe("unpaid");
  });

  it("uses the recording boundary before checking for a rate", () => {
    const view = derivePublicDues({
      households: [household()],
      rates: [],
      payments: [],
      today: "2026-12-18",
      year: 2026,
      recordingStartsOn: "2026-12-01",
    });
    const states = statesFor(view, "01");
    expect(states.slice(0, 11).every((state) => state === "not_recorded")).toBe(
      true,
    );
    expect(states[11]).toBe("unvalued");
  });

  it("marks mandatory periods without a rate as unvalued, not unpaid", () => {
    const view = derivePublicDues({
      households: [household()],
      rates: [],
      payments: [],
      today: "2026-12-18",
      year: 2026,
      recordingStartsOn: "2026-01-01",
    });
    expect(statesFor(view, "01").every((state) => state === "unvalued")).toBe(
      true,
    );
    expect(view.missingRates.map((period) => period.month)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
  });

  it("lists only active KK, preserving the KK tab order", () => {
    const view = derivePublicDues({
      households: [
        household({ id: "k2", houseNo: "03", headName: "Siti" }),
        household({ id: "k3", houseNo: "07", headName: "Pindah", active: false }),
        household({ id: "k1", houseNo: "01", headName: "Budi" }),
      ],
      rates: RATES,
      payments: [],
      today: "2026-12-18",
      year: 2026,
      recordingStartsOn: "2026-01-01",
    });
    expect(view.rows.map((row) => row.houseNo)).toEqual(["03", "01"]);
    expect(view.rows.map((row) => row.headName)).toEqual(["Siti", "Budi"]);
    expect(view.rows.every((row) => row.cells.length === 12)).toBe(true);
  });

  it("returns only public row fields, never internal household data", () => {
    const secretId = "550e8400-e29b-41d4-a716-446655440000";
    const view = derivePublicDues({
      households: [
        household({
          id: secretId,
          houseNo: "4 E - 01A",
          headName: "RIZKI",
          joinedOn: "2024-01-01",
        }),
      ],
      rates: RATES,
      payments: [payment({ householdId: secretId })],
      today: "2026-12-18",
      year: 2026,
      recordingStartsOn: "2026-01-01",
    });
    const row = view.rows[0];
    expect(Object.keys(row).sort()).toEqual(["cells", "headName", "houseNo"]);
    expect(row).toEqual({
      houseNo: "4 E - 01A",
      headName: "RIZKI",
      cells: expect.any(Array),
    });
    expect("id" in row).toBe(false);
    expect("household" in row).toBe(false);
    expect("joinedOn" in row).toBe(false);

    const serialized = JSON.stringify(view);
    expect(serialized).not.toContain(secretId);
    expect(serialized).not.toContain("household");
    expect(serialized).not.toContain("joinedOn");
    expect(serialized).not.toContain('"id"');
  });

  it("treats a missing recording boundary as no boundary", () => {
    const view = derivePublicDues({
      households: [household()],
      rates: RATES,
      payments: [],
      today: "2026-12-18",
      year: 2026,
      recordingStartsOn: null,
    });
    const states = statesFor(view, "01");
    expect(states.every((state) => state === "unpaid")).toBe(true);
    expect(view.missingRates).toHaveLength(0);
    expect(view.recordingStartsOn).toBeNull();
  });
});

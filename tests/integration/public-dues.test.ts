import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDemoDeps, resetDemoStore } from "@/lib/demo/sheets";
import { getPublicDues } from "@/lib/sheets/service";
import type { SheetServiceDeps } from "@/lib/sheets/service";

const NOW = new Date("2026-12-18T03:00:00.000Z");
const UUID_PATTERN =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function demoDeps(): SheetServiceDeps {
  return { ...getDemoDeps(), now: () => NOW };
}

beforeEach(() => {
  resetDemoStore();
});

afterEach(() => {
  resetDemoStore();
});

describe("public dues data service (ADR 0019–0025)", () => {
  it("returns active KK statuses, the recording boundary and the year selector", async () => {
    const data = await getPublicDues(demoDeps(), "2026");

    expect(data.year).toBe(2026);
    expect(data.availableYears).toEqual([2026]);
    expect(data.recordingStartsOn).toBe("2026-07-01");
    expect(data.rows).toHaveLength(4);
    expect(data.rows.map((row) => row.houseNo)).toEqual([
      "01",
      "03",
      "07",
      "12",
    ]);
    expect(data.rows.map((row) => row.headName)).toEqual([
      "Budi Santoso",
      "Siti Aminah",
      "Agus Wijaya",
      "Dewi Lestari",
    ]);
    expect(data.missingRates).toHaveLength(0);

    const budi = data.rows.find((row) => row.houseNo === "01");
    expect(budi?.cells.slice(0, 6).every((cell) => cell.state === "paid")).toBe(
      true,
    );
    expect(
      budi?.cells.slice(6).every((cell) => cell.state === "unpaid"),
    ).toBe(true);

    const siti = data.rows.find((row) => row.houseNo === "03");
    expect(
      siti?.cells.slice(0, 6).every((cell) => cell.state === "not_recorded"),
    ).toBe(true);
    expect(
      siti?.cells.slice(6).every((cell) => cell.state === "unpaid"),
    ).toBe(true);
  });

  it("falls back to the running year for an unavailable or malformed parameter", async () => {
    expect((await getPublicDues(demoDeps(), "2025")).year).toBe(2026);
    expect((await getPublicDues(demoDeps(), "abcd")).year).toBe(2026);
    expect((await getPublicDues(demoDeps())).year).toBe(2026);
  });

  it("never exposes household IDs or internal fields in the public payload", async () => {
    const data = await getPublicDues(demoDeps(), "2026");
    for (const row of data.rows) {
      expect(Object.keys(row).sort()).toEqual(["cells", "headName", "houseNo"]);
    }
    const serialized = JSON.stringify(data);
    expect(serialized).not.toMatch(UUID_PATTERN);
    expect(serialized).not.toContain("c0000000");
    expect(serialized).not.toContain("household");
    expect(serialized).not.toContain("joinedOn");
    expect(serialized).not.toContain('"id"');
  });

  it("does not expose amounts, receipts or cash data in the public payload", async () => {
    const data = await getPublicDues(demoDeps(), "2026");
    const serialized = JSON.stringify(data);
    expect(serialized).not.toContain("65000");
    expect(serialized).not.toContain("KT-");
    expect(serialized).not.toContain("receiptNo");
    expect(serialized).not.toContain("amount");
    expect(serialized).not.toContain("balance");
  });
});

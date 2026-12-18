import { describe, expect, it } from "vitest";
import { describeChanges, diffLedgerRow } from "@/lib/domain/audit";
import type { LedgerRow } from "@/lib/domain/types";

const before: LedgerRow = {
  rowNumber: 4,
  date: "2026-12-01",
  description: "Iuran sampah",
  amountIn: 0,
  amountOut: 1760000,
  balance: 10673800,
  id: "tx-1",
};

describe("diffLedgerRow", () => {
  it("returns nothing when nothing changed", () => {
    expect(
      diffLedgerRow(before, {
        date: "2026-12-01",
        description: "Iuran sampah",
        amountIn: 0,
        amountOut: 1760000,
      }),
    ).toEqual([]);
  });

  it("records old and new values per changed field", () => {
    const changes = diffLedgerRow(before, {
      date: "2026-12-02",
      description: "Iuran sampah Desember",
      amountIn: 0,
      amountOut: 1800000,
    });
    expect(changes).toEqual([
      { field: "Tanggal", oldValue: "01/12/2026", newValue: "02/12/2026" },
      {
        field: "Nama Kegiatan",
        oldValue: "Iuran sampah",
        newValue: "Iuran sampah Desember",
      },
      {
        field: "Pengeluaran",
        oldValue: "Rp 1.760.000",
        newValue: "Rp 1.800.000",
      },
    ]);
    expect(describeChanges(changes)).toContain(
      "Pengeluaran: Rp 1.760.000 -> Rp 1.800.000",
    );
  });

  it("detects a type change (out -> in)", () => {
    const changes = diffLedgerRow(before, {
      date: before.date,
      description: before.description,
      amountIn: 1760000,
      amountOut: 0,
    });
    expect(changes.map((change) => change.field)).toEqual([
      "Pemasukan",
      "Pengeluaran",
    ]);
  });
});

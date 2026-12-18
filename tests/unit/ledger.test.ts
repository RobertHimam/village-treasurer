import { describe, expect, it } from "vitest";
import { isoToSerial, serialToISO, formatDateID, todayISO } from "@/lib/domain/date";
import {
  bookBalance,
  computeNextBalance,
  findChainBreak,
  findRowById,
  hasId,
  nextRowNumber,
  parseLedgerRows,
  summarizeLedger,
} from "@/lib/domain/ledger";
import { formatRupiah, isWholeRupiah, parseRupiah } from "@/lib/domain/money";

const HEADER = ["Tanggal", "Nama Kegiatan", "Pemasukan", "Pengeluaran", "Saldo", "ID"];

describe("money", () => {
  it("formats rupiah with dot thousands separators", () => {
    expect(formatRupiah(0)).toBe("Rp 0");
    expect(formatRupiah(65000)).toBe("Rp 65.000");
    expect(formatRupiah(1234567)).toBe("Rp 1.234.567");
    expect(formatRupiah(-2500)).toBe("-Rp 2.500");
  });

  it("parses formatted and plain input", () => {
    expect(parseRupiah("1.234.567")).toBe(1234567);
    expect(parseRupiah("Rp 65.000")).toBe(65000);
    expect(parseRupiah("65000")).toBe(65000);
  });

  it("rejects decimals, zero and garbage", () => {
    expect(parseRupiah("65.000,50")).toBeNull();
    expect(parseRupiah("0")).toBeNull();
    expect(parseRupiah("abc")).toBeNull();
    expect(parseRupiah("-5000")).toBeNull();
    expect(isWholeRupiah(1000.5)).toBe(false);
  });
});

describe("dates", () => {
  it("converts between ISO dates and sheet serials", () => {
    const serial = isoToSerial("2026-01-01");
    expect(serial).toBe(46023);
    expect(serialToISO(46023)).toBe("2026-01-01");
    expect(formatDateID("2026-01-01")).toBe("01/01/2026");
  });

  it("uses the Jakarta date, not the server date", () => {
    // 2026-12-01T17:30Z is already 2026-12-02 in WIB.
    expect(todayISO(new Date("2026-12-01T17:30:00Z"))).toBe("2026-12-02");
    expect(todayISO(new Date("2026-12-01T16:30:00Z"))).toBe("2026-12-01");
  });
});

describe("ledger parsing", () => {
  const values = [
    [46023, "Pindahan", 7246800, 0, 7246800, ""],
    [46024, "Iuran", 5187000, 0, 12433800, "id-2"],
    ["", "", "", "", "", ""],
    [46025, "Iuran sampah", 0, 1760000, 10673800, "id-3"],
  ];

  it("parses serial dates and keeps real row numbers", () => {
    const rows = parseLedgerRows(values);
    expect(rows).toHaveLength(3);
    expect(rows[0].date).toBe("2026-01-01");
    expect(rows[1].rowNumber).toBe(3);
    expect(rows[1].id).toBe("id-2");
    expect(rows[2].amountOut).toBe(1760000);
  });

  it("computes the next balance and the book balance", () => {
    const rows = parseLedgerRows(values);
    expect(bookBalance(rows)).toBe(10673800);
    expect(computeNextBalance(10673800, 100000, 0)).toBe(10773800);
    expect(computeNextBalance(10673800, 0, 50000)).toBe(10623800);
  });

  it("finds the first broken row of the chain", () => {
    const rows = parseLedgerRows([
      [46023, "Pindahan", 1000, 0, 1000, ""],
      [46024, "Masuk", 500, 0, 1500, ""],
      [46025, "Rusak", 500, 0, 9999, ""],
      [46026, "Setelah", 500, 0, 10499, ""],
    ]);
    expect(findChainBreak(rows)).toEqual({
      rowNumber: 4,
      expected: 2000,
      actual: 9999,
    });
  });

  it("accepts an intact chain", () => {
    expect(findChainBreak(parseLedgerRows(values))).toBeNull();
  });

  it("finds rows and ids and the next append row", () => {
    const rows = parseLedgerRows(values);
    expect(findRowById(rows, "id-3")?.rowNumber).toBe(5);
    expect(hasId(rows, "id-2")).toBe(true);
    expect(hasId(rows, "missing")).toBe(false);
    expect(nextRowNumber(rows)).toBe(6);
    expect(nextRowNumber([])).toBe(2);
  });

  it("sums in and out amounts", () => {
    const rows = parseLedgerRows(values);
    expect(summarizeLedger(rows)).toEqual({
      totalIn: 12433800,
      totalOut: 1760000,
    });
  });

  it("treats the header row as row 1 and skips it", () => {
    const rows = parseLedgerRows([HEADER, values[0]]);
    expect(rows[0].rowNumber).toBe(2);
  });
});

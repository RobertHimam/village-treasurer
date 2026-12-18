import { describe, expect, it } from "vitest";
import {
  computeStaticBalances,
  detectSpanningSaldoFormula,
  isOwnBalanceFormula,
  summarizeBalanceMigration,
} from "@/lib/sheets/bootstrap";

describe("detectSpanningSaldoFormula (B1)", () => {
  it("flags a SCAN array formula in the Saldo column", () => {
    const scan = detectSpanningSaldoFormula([
      ["Saldo"],
      ["=SCAN(0,C2:C1000-LAMBDA(acc,cur,acc+cur))"],
    ]);
    expect(scan.spanning).toBe(true);
    expect(scan.reason).toMatch(/Formula array/i);
  });

  it("flags a formula in the header cell E1", () => {
    const scan = detectSpanningSaldoFormula([["=ARRAYFORMULA(C2:C100)"]]);
    expect(scan.spanning).toBe(true);
    expect(scan.rowNumber).toBe(1);
  });

  it("flags ARRAYFORMULA, MAP and BYROW", () => {
    for (const formula of [
      "=ARRAYFORMULA(E2+C3-D3)",
      "=MAP(C2:C10,D2:D10,LAMBDA(a,b,a-b))",
      "=BYROW(C2:D10,LAMBDA(r,SUM(r)))",
    ]) {
      expect(
        detectSpanningSaldoFormula([["Saldo"], [formula]]).spanning,
        formula,
      ).toBe(true);
    }
  });

  it("accepts the app's own per-row balance formulas", () => {
    const scan = detectSpanningSaldoFormula([
      ["Saldo"],
      ["=0+C2-D2"],
      ["=E2+C3-D3"],
      ["=E3+C4-D4"],
    ]);
    expect(scan.spanning).toBe(false);
  });

  it("flags an unexpected formula shape", () => {
    const scan = detectSpanningSaldoFormula([["Saldo"], ["=SUM(C2:C10)"]]);
    expect(scan.spanning).toBe(true);
  });

  it("accepts static numbers (already migrated)", () => {
    const scan = detectSpanningSaldoFormula([["Saldo"], [7246800], [12433800]]);
    expect(scan.spanning).toBe(false);
  });
});

describe("isOwnBalanceFormula", () => {
  it("matches only the formula for that exact row", () => {
    expect(isOwnBalanceFormula("=0+C2-D2", 2)).toBe(true);
    expect(isOwnBalanceFormula("=E3+C4-D4", 4)).toBe(true);
    expect(isOwnBalanceFormula("=E2+C4-D4", 4)).toBe(false);
    expect(isOwnBalanceFormula("=E3+C4-D4", 5)).toBe(false);
  });
});

describe("computeStaticBalances", () => {
  it("recomputes the running balance from in/out amounts", () => {
    expect(
      computeStaticBalances([
        { amountIn: 7246800, amountOut: 0 },
        { amountIn: 5187000, amountOut: 0 },
        { amountIn: 0, amountOut: 1760000 },
      ]),
    ).toEqual([7246800, 12433800, 10673800]);
  });

  it("handles an empty ledger", () => {
    expect(computeStaticBalances([])).toEqual([]);
  });
});

describe("summarizeBalanceMigration", () => {
  it("reports a match when figures are unchanged", () => {
    const summary = summarizeBalanceMigration([100, 200], [100, 200]);
    expect(summary).toMatchObject({
      rows: 2,
      beforeLast: 200,
      afterLast: 200,
      matches: true,
      firstMismatchRow: null,
    });
  });

  it("names the first row whose figure would change", () => {
    const summary = summarizeBalanceMigration([100, 999, 300], [100, 200, 300]);
    expect(summary.matches).toBe(false);
    expect(summary.firstMismatchRow).toBe(3);
  });
});

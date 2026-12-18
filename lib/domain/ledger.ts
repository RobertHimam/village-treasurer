import { isValidISODate, parseDateID, serialToISO } from "./date";
import { roundRupiah } from "./money";
import type { LedgerRow } from "./types";

/** Convert a Sheets cell into a number, or 0 when empty/unparseable. */
export function cellToNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const cleaned = value.replace(/\s/g, "").replace(/\./g, "").replace(/,/g, ".");
    if (!cleaned) return 0;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function cellToDate(value: unknown): string {
  if (typeof value === "number") return serialToISO(value) ?? "";
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (isValidISODate(trimmed)) return trimmed;
  return parseDateID(trimmed) ?? "";
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

/**
 * Parse rows read from a ledger tab (range `TAB!A2:F`).
 * Empty rows are skipped but keep their real row number, which lets
 * `findRowGap` detect a blank row in the middle.
 */
export function parseLedgerRows(
  values: readonly unknown[][],
  firstRowNumber = 2,
): LedgerRow[] {
  const rows: LedgerRow[] = [];
  values.forEach((cells, index) => {
    const [dateCell, descriptionCell, inCell, outCell, balanceCell, idCell] =
      cells ?? [];
    const row: LedgerRow = {
      rowNumber: firstRowNumber + index,
      date: cellToDate(dateCell),
      description: cellToString(descriptionCell),
      amountIn: cellToNumber(inCell),
      amountOut: cellToNumber(outCell),
      balance: cellToNumber(balanceCell),
      id: cellToString(idCell),
    };
    const isEmpty =
      !row.date &&
      !row.description &&
      row.amountIn === 0 &&
      row.amountOut === 0 &&
      row.balance === 0 &&
      !row.id;
    if (!isEmpty) rows.push(row);
  });
  return rows;
}

export function computeNextBalance(
  previousBalance: number,
  amountIn: number,
  amountOut: number,
): number {
  return roundRupiah(previousBalance + amountIn - amountOut);
}

export interface ChainBreak {
  rowNumber: number;
  expected: number;
  actual: number;
}

/**
 * Validate the running-balance chain. The first row is the opening balance and
 * is taken as given; every later row must equal previous + in - out.
 * Returns the first inconsistent row, or null when the chain is intact.
 */
export function findChainBreak(rows: readonly LedgerRow[]): ChainBreak | null {
  for (let index = 1; index < rows.length; index += 1) {
    const previous = rows[index - 1];
    const current = rows[index];
    const expected = computeNextBalance(
      previous.balance,
      current.amountIn,
      current.amountOut,
    );
    if (Math.abs(expected - current.balance) > 0.005) {
      return {
        rowNumber: current.rowNumber,
        expected,
        actual: current.balance,
      };
    }
  }
  return null;
}

/**
 * A blank row between data rows breaks `=E{row-1}+C{row}-D{row}`. The app
 * refuses to write until it is removed. Returns the first missing row number,
 * or null when rows are contiguous from row 2 upward.
 */
export function findRowGap(rows: readonly LedgerRow[]): number | null {
  if (rows.length === 0) return null;
  if (rows[0].rowNumber !== 2) return 2;
  for (let index = 1; index < rows.length; index += 1) {
    if (rows[index].rowNumber !== rows[index - 1].rowNumber + 1) {
      return rows[index - 1].rowNumber + 1;
    }
  }
  return null;
}

export function lastRowOf(rows: readonly LedgerRow[]): LedgerRow | null {
  return rows.length > 0 ? rows[rows.length - 1] : null;
}

export function bookBalance(rows: readonly LedgerRow[]): number {
  return lastRowOf(rows)?.balance ?? 0;
}

export function findRowById(
  rows: readonly LedgerRow[],
  id: string,
): LedgerRow | null {
  return rows.find((row) => row.id === id) ?? null;
}

export function hasId(rows: readonly LedgerRow[], id: string): boolean {
  return rows.some((row) => row.id === id);
}

/** Next sheet row number for an append below the given rows. */
export function nextRowNumber(rows: readonly LedgerRow[]): number {
  const last = lastRowOf(rows);
  return last ? last.rowNumber + 1 : 2;
}

/** The balance formula written on a new or recalculated row. */
export function balanceFormula(rowNumber: number): string {
  return rowNumber <= 2
    ? `=0+C${rowNumber}-D${rowNumber}`
    : `=E${rowNumber - 1}+C${rowNumber}-D${rowNumber}`;
}

export interface BalanceWrite {
  rowNumber: number;
  expected: number;
  formula: string;
}

/**
 * Balances that must be rewritten after editing row `index`.
 * Only rows whose stored balance no longer matches are returned, so a
 * description-only edit writes no Saldo cell at all (M2).
 */
export function planBalanceWrites(
  rows: readonly LedgerRow[],
  index: number,
  amountIn: number,
  amountOut: number,
): BalanceWrite[] {
  const writes: BalanceWrite[] = [];
  let running = index === 0 ? 0 : rows[index - 1].balance;
  for (let cursor = index; cursor < rows.length; cursor += 1) {
    const rowIn = cursor === index ? amountIn : rows[cursor].amountIn;
    const rowOut = cursor === index ? amountOut : rows[cursor].amountOut;
    running = computeNextBalance(running, rowIn, rowOut);
    if (Math.abs(running - rows[cursor].balance) > 0.005) {
      writes.push({
        rowNumber: rows[cursor].rowNumber,
        expected: running,
        formula: balanceFormula(rows[cursor].rowNumber),
      });
    }
  }
  return writes;
}

/** Group consecutive row numbers so one update can cover a run of cells. */
export function groupContiguousRows(
  writes: readonly BalanceWrite[],
): BalanceWrite[][] {
  const groups: BalanceWrite[][] = [];
  for (const write of writes) {
    const lastGroup = groups[groups.length - 1];
    if (
      lastGroup &&
      write.rowNumber === lastGroup[lastGroup.length - 1].rowNumber + 1
    ) {
      lastGroup.push(write);
    } else {
      groups.push([write]);
    }
  }
  return groups;
}

export function summarizeLedger(rows: readonly LedgerRow[]) {
  return rows.reduce(
    (acc, row) => ({
      totalIn: roundRupiah(acc.totalIn + row.amountIn),
      totalOut: roundRupiah(acc.totalOut + row.amountOut),
    }),
    { totalIn: 0, totalOut: 0 },
  );
}

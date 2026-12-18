/**
 * Pure helpers for the spreadsheet bootstrap (B1).
 *
 * The real ledger tabs carry an array formula (SCAN) anchored in the Saldo
 * column. ADR 0015 forbids it because it blocks row appends, so the bootstrap
 * must detect it and refuse to continue until a one-off migration replaces it
 * with static per-row values.
 */
import { computeNextBalance } from "@/lib/domain/ledger";

export interface SaldoFormulaScan {
  spanning: boolean;
  reason: string | null;
  /** Sheet row where the offending formula was found. */
  rowNumber: number | null;
}

const ARRAY_FUNCTIONS =
  /(^|[^A-Z])(SCAN|ARRAYFORMULA|ARRAY_CONSTRAIN|MAP|BYROW|BYCOL|REDUCE|MAKEARRAY|LAMBDA|OFFSET|INDIRECT)\s*\(/i;

/** The only formulas this app writes on a Saldo cell. */
export function isOwnBalanceFormula(
  formula: string,
  rowNumber: number,
): boolean {
  const compact = formula.replace(/\s/g, "").toUpperCase();
  const own =
    rowNumber <= 2
      ? `=0+C${rowNumber}-D${rowNumber}`
      : `=E${rowNumber - 1}+C${rowNumber}-D${rowNumber}`;
  return compact === own;
}

/**
 * Inspect the first Saldo cells read with `valueRenderOption=FORMULA`.
 * A formula in the header row, an array function, or any formula shape other
 * than the per-row balance counts as "spanning".
 */
export function detectSpanningSaldoFormula(
  values: readonly unknown[][],
  firstRowNumber = 1,
): SaldoFormulaScan {
  for (let index = 0; index < values.length; index += 1) {
    const raw = values[index]?.[0];
    if (typeof raw !== "string") continue;
    const formula = raw.trim();
    if (!formula.startsWith("=")) continue;
    const rowNumber = firstRowNumber + index;

    if (rowNumber === 1) {
      return {
        spanning: true,
        reason:
          "Sel E1 berisi formula, padahal seharusnya judul kolom \"Saldo\".",
        rowNumber,
      };
    }
    if (ARRAY_FUNCTIONS.test(formula)) {
      return {
        spanning: true,
        reason: `Formula array terdeteksi di E${rowNumber}: ${formula.slice(0, 120)}`,
        rowNumber,
      };
    }
    if (!isOwnBalanceFormula(formula, rowNumber)) {
      return {
        spanning: true,
        reason: `Formula Saldo di E${rowNumber} bukan rumus per baris aplikasi: ${formula.slice(0, 120)}`,
        rowNumber,
      };
    }
  }
  return { spanning: false, reason: null, rowNumber: null };
}

function isBlankCell(value: unknown): boolean {
  return value === "" || value === null || value === undefined;
}

export interface SaldoColumnState {
  spanning: boolean;
  /** Header says "Saldo" but data rows have an empty balance cell. */
  interrupted: boolean;
  /** Data row numbers whose Saldo cell is empty. */
  missingRows: number[];
}

/**
 * Decide what the Saldo column needs before the app may write:
 *  - spanning: an array/foreign formula is still there and must be migrated;
 *  - interrupted: a previous migration cleared the column but died before
 *    writing the static values, so it must be recomputed (Cacat 2).
 */
export function detectSaldoState(input: {
  headerFormulas: readonly unknown[][];
  dataRowNumbers: readonly number[];
  /** E2:E{lastRow} read with UNFORMATTED_VALUE, one entry per row. */
  balanceValues: readonly unknown[][];
}): SaldoColumnState {
  const scan = detectSpanningSaldoFormula(input.headerFormulas, 1);
  const header = String(input.headerFormulas[0]?.[0] ?? "").trim();
  const missingRows = input.dataRowNumbers.filter((rowNumber) =>
    isBlankCell(input.balanceValues[rowNumber - 2]?.[0]),
  );

  return {
    spanning: scan.spanning,
    interrupted:
      !scan.spanning &&
      header.toLowerCase() === "saldo" &&
      input.dataRowNumbers.length > 0 &&
      missingRows.length > 0,
    missingRows,
  };
}

/**
 * A dense E2:E{lastRow} column: computed values on data rows and an empty cell
 * on blank rows, so a gap keeps its position instead of shifting every balance
 * upward (Cacat 1).
 */
export function buildDenseBalanceColumn(
  rows: readonly { rowNumber: number }[],
  values: readonly number[],
): Array<number | string> {
  if (rows.length === 0) return [];
  const lastRow = rows[rows.length - 1].rowNumber;
  const dense: Array<number | string> = new Array(lastRow - 1).fill("");
  rows.forEach((row, index) => {
    dense[row.rowNumber - 2] = values[index] ?? 0;
  });
  return dense;
}

export interface BalanceInputRow {
  amountIn: number;
  amountOut: number;
}

/**
 * Recompute every Saldo value from the Pemasukan/Pengeluaran columns, so the
 * migration can replace the array formula without changing any figure.
 */
export function computeStaticBalances(
  rows: readonly BalanceInputRow[],
): number[] {
  let running = 0;
  return rows.map((row) => {
    running = computeNextBalance(running, row.amountIn, row.amountOut);
    return running;
  });
}

export interface BalanceMigrationSummary {
  rows: number;
  beforeLast: number | null;
  afterLast: number | null;
  /** True when the recomputed figures match what the sheet currently shows. */
  matches: boolean;
  firstMismatchRow: number | null;
}

export function summarizeBalanceMigration(
  before: readonly number[],
  after: readonly number[],
): BalanceMigrationSummary {
  let firstMismatchRow: number | null = null;
  for (let index = 0; index < Math.max(before.length, after.length); index += 1) {
    const a = before[index] ?? 0;
    const b = after[index] ?? 0;
    if (Math.abs(a - b) > 0.005) {
      firstMismatchRow = index + 2;
      break;
    }
  }
  return {
    rows: after.length,
    beforeLast: before.length ? before[before.length - 1] : null,
    afterLast: after.length ? after[after.length - 1] : null,
    matches: firstMismatchRow === null,
    firstMismatchRow,
  };
}

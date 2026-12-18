/**
 * Iuran Wajib (mandatory dues) domain — rate per period (ADR 0007), receipt
 * numbers for multi-period payments (ADR 0010) and arrears derivation
 * (ADR 0011).
 *
 * Pure functions only: this module is imported by the server service and by
 * the client payment form, so it must not touch Node APIs or the spreadsheet.
 */
import { isValidISODate } from "./date";
import type { DuesPeriod, Household } from "./types";

/** A rate row of the TARIF tab. Old rows are never edited (ADR 0007). */
export interface Rate {
  id: string;
  year: number;
  /** ISO yyyy-mm-dd. Applies to every period starting on or after this date. */
  effectiveFrom: string;
  total: number;
  kasRt: number;
  dansos: number;
  seventeen: number;
}

/** One row of the IURAN tab: one period settled by one payment. */
export interface DuesRow {
  id: string;
  receiptNo: string;
  householdId: string;
  /** Date the money was received (ISO), not the period it settles. */
  date: string;
  year: number;
  month: number;
  amount: number;
  rateId: string;
  recordedBy: string;
  /** 1-based sheet row number. */
  rowNumber: number;
}

export interface ReceiptPeriod {
  year: number;
  month: number;
  amount: number;
  rate: Rate | null;
}

/** Everything the receipt screen shows, rebuilt from IURAN + TARIF + KK. */
export interface Receipt {
  number: string;
  household: Household;
  date: string;
  recordedBy: string;
  periods: ReceiptPeriod[];
  total: number;
  split: { kasRt: number; dansos: number; seventeen: number };
}

export const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

export function isPlausibleYear(year: number): boolean {
  return Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR;
}

export function isPlausibleMonth(month: number): boolean {
  return Number.isInteger(month) && month >= 1 && month <= 12;
}

/** Sortable key for a period: 2026-01 -> 24313. */
export function periodKey(year: number, month: number): number {
  return year * 12 + month;
}

/** Stable period code used as a map key: "2026-01". */
export function periodCode(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** First ISO day of the period. */
export function periodStart(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;
}

/** "Januari 2026" */
export function periodLabel(year: number, month: number): string {
  const name = MONTH_NAMES_ID[month - 1] ?? String(month);
  return `${name} ${year}`;
}

/** "01/2026" — the compact form used in ledger descriptions and tables. */
export function periodShort(year: number, month: number): string {
  return `${String(month).padStart(2, "0")}/${year}`;
}

export function currentPeriod(today: string): DuesPeriod {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return { year, month };
}

/** True when the period has not started yet (or is the month in progress). */
export function isFuturePeriod(period: DuesPeriod, today: string): boolean {
  const now = currentPeriod(today);
  return periodKey(period.year, period.month) > periodKey(now.year, now.month);
}

/** True only when the whole period is over — the rule for counting arrears. */
export function isPastPeriod(period: DuesPeriod, today: string): boolean {
  const now = currentPeriod(today);
  return periodKey(period.year, period.month) < periodKey(now.year, now.month);
}

/**
 * The rate that values a period: the latest `Berlaku Dari` that falls on or
 * before the first day of the period (ADR 0007). A rate therefore starts to
 * apply from the first period that begins on or after its effective date, and
 * keeps applying until a newer row replaces it — which is what keeps an old
 * arrears payment valued at its original split forever.
 */
export function rateForPeriod(
  rates: readonly Rate[],
  year: number,
  month: number,
): Rate | null {
  const start = periodStart(year, month);
  let chosen: Rate | null = null;
  for (const rate of rates) {
    if (!isValidISODate(rate.effectiveFrom)) continue;
    if (rate.effectiveFrom > start) continue;
    if (!chosen || rate.effectiveFrom > chosen.effectiveFrom) chosen = rate;
  }
  return chosen;
}

export interface ResolvedPeriod {
  period: DuesPeriod;
  rate: Rate | null;
}

/** Pair every requested period with the rate that values it. */
export function resolvePeriods(
  rates: readonly Rate[],
  periods: readonly DuesPeriod[],
): ResolvedPeriod[] {
  return periods.map((period) => ({
    period,
    rate: rateForPeriod(rates, period.year, period.month),
  }));
}

/** Sum of the period totals — the exact amount a payment must hand over. */
export function totalOf(resolved: readonly ResolvedPeriod[]): number {
  return resolved.reduce((sum, item) => sum + (item.rate?.total ?? 0), 0);
}

/** Sum of the per-book splits of the resolved periods. */
export function splitOf(resolved: readonly ResolvedPeriod[]): {
  kasRt: number;
  dansos: number;
  seventeen: number;
} {
  return resolved.reduce(
    (sum, item) => ({
      kasRt: sum.kasRt + (item.rate?.kasRt ?? 0),
      dansos: sum.dansos + (item.rate?.dansos ?? 0),
      seventeen: sum.seventeen + (item.rate?.seventeen ?? 0),
    }),
    { kasRt: 0, dansos: 0, seventeen: 0 },
  );
}

/* -------------------------------------------------------------------------- */
/* Receipt numbers                                                            */
/* -------------------------------------------------------------------------- */

/** "KT-YYYYMM-####" derived from the date the money was received (PRD 4.1). */
export function receiptNumber(dateISO: string, sequence: number): string {
  return `${receiptPrefix(dateISO)}${String(sequence).padStart(4, "0")}`;
}

/** "KT-202601-" for 2026-01-05. */
export function receiptPrefix(dateISO: string): string {
  return `KT-${dateISO.slice(0, 4)}${dateISO.slice(5, 7)}-`;
}

/** PRD §3.5: KT-YYYYMM-#### (hyphen after KT, as well as before the sequence). */
export const RECEIPT_PATTERN = /^KT-(\d{4})(\d{2})-(\d{4})$/;

export function isReceiptNumber(value: string): boolean {
  return RECEIPT_PATTERN.test(value);
}

/**
 * Next free sequence for a prefix, computed from the receipt numbers already
 * in IURAN. Always called inside the write lock, so two payments queued behind
 * each other cannot take the same number (ADR 0015).
 */
export function nextReceiptSequence(
  existing: readonly string[],
  prefix: string,
): number {
  let max = 0;
  for (const number of existing) {
    if (!number.startsWith(prefix)) continue;
    const tail = number.slice(prefix.length);
    if (!/^\d{4}$/.test(tail)) continue;
    const sequence = Number(tail);
    if (sequence > max) max = sequence;
  }
  return max + 1;
}

/* -------------------------------------------------------------------------- */
/* Receipt building                                                           */
/* -------------------------------------------------------------------------- */

function comparePeriod(a: ReceiptPeriod, b: ReceiptPeriod): number {
  return periodKey(a.year, a.month) - periodKey(b.year, b.month);
}

function buildReceipt(
  number: string,
  rows: readonly DuesRow[],
  households: readonly Household[],
  rates: readonly Rate[],
): Receipt | null {
  const household = households.find((item) => item.id === rows[0]?.householdId);
  if (!household) return null;

  const periods: ReceiptPeriod[] = rows.map((row) => ({
    year: row.year,
    month: row.month,
    amount: row.amount,
    rate:
      rates.find((rate) => rate.id === row.rateId) ??
      rateForPeriod(rates, row.year, row.month),
  }));
  periods.sort(comparePeriod);

  const split = periods.reduce(
    (sum, item) => ({
      kasRt: sum.kasRt + (item.rate?.kasRt ?? 0),
      dansos: sum.dansos + (item.rate?.dansos ?? 0),
      seventeen: sum.seventeen + (item.rate?.seventeen ?? 0),
    }),
    { kasRt: 0, dansos: 0, seventeen: 0 },
  );

  return {
    number,
    household,
    date: rows[0].date,
    recordedBy: rows[0].recordedBy,
    periods,
    total: periods.reduce((sum, item) => sum + item.amount, 0),
    split,
  };
}

/**
 * Group IURAN rows into receipts, newest first. The total of one receipt is the
 * sum of the `Nominal` of its rows (PRD §4.1).
 */
export function buildReceipts(
  rows: readonly DuesRow[],
  households: readonly Household[],
  rates: readonly Rate[],
  householdId?: string,
): Receipt[] {
  const groups = new Map<string, DuesRow[]>();
  for (const row of rows) {
    if (householdId && row.householdId !== householdId) continue;
    const group = groups.get(row.receiptNo);
    if (group) group.push(row);
    else groups.set(row.receiptNo, [row]);
  }

  const receipts: Receipt[] = [];
  for (const [number, group] of groups) {
    const receipt = buildReceipt(number, group, households, rates);
    if (receipt) receipts.push(receipt);
  }

  receipts.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return a.number < b.number ? 1 : -1;
  });
  return receipts;
}

/** "KK id" -> set of "2026-01" period codes already settled. */
export function paidPeriodsByHousehold(
  rows: readonly DuesRow[],
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const row of rows) {
    const key = row.householdId;
    const set = map.get(key) ?? new Set<string>();
    set.add(periodCode(row.year, row.month));
    map.set(key, set);
  }
  return map;
}

/* -------------------------------------------------------------------------- */
/* Arrears (ADR 0011)                                                         */
/* -------------------------------------------------------------------------- */

export type MatrixCellState =
  /** Settled by an IURAN row. */
  | "paid"
  /** Past, active, valuated and still unpaid — the arrears themselves. */
  | "unpaid"
  /** Past but no rate values it, so it cannot be counted yet. */
  | "unvalued"
  /** Before per-KK recording began: aggregated only, never "unpaid" (PRD §5.4). */
  | "not_recorded"
  /** Not a duty of this KK: not due yet, or the KK had not joined. */
  | "not_due";

export interface MatrixCell {
  month: number;
  state: MatrixCellState;
}

export interface ArrearsEntry {
  household: Household;
  unpaid: Array<{ year: number; month: number; amount: number }>;
  total: number;
  /** Oldest unpaid period, used for the sort order. */
  oldest: DuesPeriod | null;
}

export interface ArrearsView {
  /** KK in arrears, oldest unpaid period first (PRD §3.6). */
  entries: ArrearsEntry[];
  /** One row per active KK with Jan–Dec cells for the selected year. */
  matrix: Array<{ household: Household; cells: MatrixCell[] }>;
  /** Periods that cannot be valued because no rate covers them. */
  missingRates: DuesPeriod[];
  /**
   * First month with per-KK records, from PENGATURAN (`mulai_catat_per_kk`).
   * Earlier periods are "tidak tercatat per KK" (PRD §5.4), not arrears.
   */
  recordingStartsOn: string | null;
}

export interface ArrearsInput {
  households: readonly Household[];
  rates: readonly Rate[];
  payments: readonly DuesRow[];
  /** ISO date; the current month is not arrears until it ends. */
  today: string;
  /** Year shown by the matrix. */
  year: number;
  /**
   * Go-live date for per-KK records (ISO, optional). Never default this to the
   * first rate or to "forever": an unset value means no boundary, which is the
   * behaviour a spreadsheet that has not been configured expects.
   */
  recordingStartsOn?: string | null;
}

/** PENGATURAN key that holds the go-live date for per-KK records. */
export const RECORDING_START_KEY = "mulai_catat_per_kk";

/** Month key of an ISO date, or null when the date is empty/invalid. */
export function monthKeyOf(isoDate: string | null | undefined): number | null {
  if (!isoDate || !isValidISODate(isoDate)) return null;
  return periodKey(
    Number(isoDate.slice(0, 4)),
    Number(isoDate.slice(5, 7)),
  );
}

/**
 * Which month per-KK records start from.
 *
 * The configured `mulai_catat_per_kk` date wins. Without it the boundary is the
 * current month: PRD §5.4 says per-KK reports and arrears *start empty*, and
 * guessing from the first payment would either hide real arrears or bill the
 * aggregate-only history. Configuring the key on bootstrap makes it match the
 * real go-live date.
 */
export function resolveRecordingStart(input: {
  configured: string | null;
  today: string;
}): string {
  if (input.configured && isValidISODate(input.configured)) {
    // A plausible year only: "9999-12-31" would mark every period as not
    // recorded and empty the arrears list (L, LOW note).
    const year = Number(input.configured.slice(0, 4));
    if (year >= MIN_YEAR && year <= MAX_YEAR) return input.configured;
  }
  return periodStart(
    Number(input.today.slice(0, 4)),
    Number(input.today.slice(5, 7)),
  );
}

/**
 * Derive arrears from IURAN — never stored separately (PRD §4.2).
 *
 * Rules: only periods already past, only KK that were active and had already
 * joined during that period, valued at the rate of the period itself. Periods
 * before per-KK recording started (the app go-live) are reported as
 * "tidak tercatat" and never as unpaid: the old sheet only kept monthly
 * aggregates, so charging them would double-bill (PRD §5.4). Inactive KK are
 * left out entirely: the model has no "moved out" date, and PRD §3.4 keeps them
 * out of the collection list.
 */
export function deriveArrears(input: ArrearsInput): ArrearsView {
  const now = currentPeriod(input.today);
  const nowKey = periodKey(now.year, now.month);
  const recordingKey = monthKeyOf(input.recordingStartsOn);
  const paid = new Set(
    input.payments.map((row) => `${row.householdId}|${periodCode(row.year, row.month)}`),
  );
  const missing = new Map<string, DuesPeriod>();

  const entries: ArrearsEntry[] = [];
  const matrix: ArrearsView["matrix"] = [];

  for (const household of input.households) {
    if (!household.active) continue;

    const joinedKey =
      household.joinedOn && isValidISODate(household.joinedOn)
        ? periodKey(
            Number(household.joinedOn.slice(0, 4)),
            Number(household.joinedOn.slice(5, 7)),
          )
        : null;

    const cells: MatrixCell[] = [];
    const unpaid: ArrearsEntry["unpaid"] = [];

    for (let month = 1; month <= 12; month += 1) {
      const period = { year: input.year, month };
      const key = periodKey(input.year, month);
      const isPaid = paid.has(`${household.id}|${periodCode(input.year, month)}`);

      if (isPaid) {
        cells.push({ month, state: "paid" });
        continue;
      }
      // The current month only becomes arrears once it has ended.
      if (key >= nowKey) {
        cells.push({ month, state: "not_due" });
        continue;
      }
      if (joinedKey !== null && key < joinedKey) {
        cells.push({ month, state: "not_due" });
        continue;
      }
      // Before go-live the old sheet has aggregates only: not this KK's debt.
      if (recordingKey !== null && key < recordingKey) {
        cells.push({ month, state: "not_recorded" });
        continue;
      }
      const rate = rateForPeriod(input.rates, input.year, month);
      if (!rate) {
        missing.set(periodCode(input.year, month), period);
        cells.push({ month, state: "unvalued" });
        continue;
      }
      cells.push({ month, state: "unpaid" });
      unpaid.push({ year: input.year, month, amount: rate.total });
    }

    matrix.push({ household, cells });

    const oldest = unpaid[0];
    if (oldest) {
      entries.push({
        household,
        unpaid,
        total: unpaid.reduce((sum, item) => sum + item.amount, 0),
        oldest: { year: oldest.year, month: oldest.month },
      });
    }
  }

  entries.sort((a, b) => {
    const aOldest = a.oldest;
    const bOldest = b.oldest;
    if (aOldest && bOldest) {
      const diff =
        periodKey(aOldest.year, aOldest.month) -
        periodKey(bOldest.year, bOldest.month);
      if (diff !== 0) return diff;
    }
    return a.household.houseNo.localeCompare(b.household.houseNo, "id", {
      numeric: true,
    });
  });

  const missingRates = [...missing.values()].sort(
    (a, b) => periodKey(a.year, a.month) - periodKey(b.year, b.month),
  );

  return { entries, matrix, missingRates, recordingStartsOn: input.recordingStartsOn ?? null };
}

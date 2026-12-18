/**
 * Halaman Iuran Warga domain (ADR 0019–0025): public, read-only monthly status
 * for active households. Pure functions only; the internal arrears rules
 * (`deriveArrears`) stay untouched because the public page also marks the
 * running month as "Belum lunas" and hides inactive households (ADR 0021/0024).
 */
import { isValidISODate } from "./date";
import {
  isPlausibleYear,
  monthKeyOf,
  periodCode,
  periodKey,
  rateForPeriod,
  type DuesRow,
  type Rate,
} from "./dues";
import type { DuesPeriod, Household } from "./types";

export type PublicDuesCellState =
  | "paid"
  | "unpaid"
  | "unvalued"
  | "not_recorded"
  | "not_due";

export interface PublicDuesCell {
  month: number;
  state: PublicDuesCellState;
}

/**
 * One public row: only the fields allowed by ADR 0023 (house number, head
 * name, monthly status). Internal IDs and KK metadata never leave this module.
 */
export interface PublicDuesRow {
  houseNo: string;
  headName: string;
  cells: PublicDuesCell[];
}

export interface PublicDuesResult {
  /** One row per active KK, in the same order as the KK tab. */
  rows: PublicDuesRow[];
  /** Periods that cannot be valued because no rate covers them. */
  missingRates: DuesPeriod[];
  recordingStartsOn: string | null;
}

export interface PublicDuesInput {
  households: readonly Household[];
  rates: readonly Rate[];
  payments: readonly DuesRow[];
  /** Today in WIB (ISO yyyy-mm-dd). */
  today: string;
  /** Year shown as 12 monthly columns. */
  year: number;
  /** First month of per-KK records (ISO); null/undefined means no boundary. */
  recordingStartsOn?: string | null;
}

function parseYear(value: string | number | null | undefined): number | null {
  if (typeof value === "number") {
    return isPlausibleYear(value) ? value : null;
  }
  if (typeof value === "string" && /^\d{4}$/.test(value.trim())) {
    const year = Number(value.trim());
    return isPlausibleYear(year) ? year : null;
  }
  return null;
}

/**
 * Years offered by the public selector: the running year plus every year with
 * at least one IURAN row, newest first (ADR 0022). The running year is always
 * available even before its first payment exists.
 */
export function publicDuesYears(
  payments: readonly Pick<DuesRow, "year">[],
  currentYear: number,
): number[] {
  const years = new Set<number>();
  if (isPlausibleYear(currentYear)) years.add(currentYear);
  for (const payment of payments) {
    if (isPlausibleYear(payment.year)) years.add(payment.year);
  }
  if (years.size === 0) years.add(currentYear);
  return [...years].sort((a, b) => b - a);
}

/**
 * Resolve `?tahun=YYYY` against the offered years. Any missing, malformed or
 * unavailable year falls back to the running year (ADR 0022).
 */
export function resolvePublicDuesYear(
  requested: string | number | null | undefined,
  availableYears: readonly number[],
  currentYear: number,
): number {
  const year = parseYear(requested);
  if (year !== null && availableYears.includes(year)) return year;
  return currentYear;
}

/**
 * Derive the public monthly matrix. For each active KK × month, check in order
 * (ADR 0021, 0024):
 * 1. IURAN row exists -> paid (including before the recording boundary);
 * 2. month after the running month -> not_due;
 * 3. month before the KK joined -> not_due;
 * 4. month before mulai_catat_per_kk without IURAN -> not_recorded;
 * 5. no rate covers the period -> unvalued ("Belum ada tarif");
 * 6. otherwise (including the running month) -> unpaid.
 *
 * Inactive KK are omitted entirely. The KK input order (tab order) is kept.
 */
export function derivePublicDues(input: PublicDuesInput): PublicDuesResult {
  const nowYear = Number(input.today.slice(0, 4));
  const nowMonth = Number(input.today.slice(5, 7));
  const nowKey = periodKey(nowYear, nowMonth);
  const recordingKey = monthKeyOf(input.recordingStartsOn);

  const paid = new Set(
    input.payments.map(
      (row) => `${row.householdId}|${periodCode(row.year, row.month)}`,
    ),
  );
  const missing = new Map<string, DuesPeriod>();
  const rows: PublicDuesRow[] = [];

  for (const household of input.households) {
    if (!household.active) continue;

    const joinedKey =
      household.joinedOn && isValidISODate(household.joinedOn)
        ? periodKey(
            Number(household.joinedOn.slice(0, 4)),
            Number(household.joinedOn.slice(5, 7)),
          )
        : null;

    const cells: PublicDuesCell[] = [];
    for (let month = 1; month <= 12; month += 1) {
      const key = periodKey(input.year, month);
      if (paid.has(`${household.id}|${periodCode(input.year, month)}`)) {
        cells.push({ month, state: "paid" });
        continue;
      }
      if (key > nowKey) {
        cells.push({ month, state: "not_due" });
        continue;
      }
      if (joinedKey !== null && key < joinedKey) {
        cells.push({ month, state: "not_due" });
        continue;
      }
      if (recordingKey !== null && key < recordingKey) {
        cells.push({ month, state: "not_recorded" });
        continue;
      }
      if (!rateForPeriod(input.rates, input.year, month)) {
        missing.set(periodCode(input.year, month), {
          year: input.year,
          month,
        });
        cells.push({ month, state: "unvalued" });
        continue;
      }
      cells.push({ month, state: "unpaid" });
    }

    rows.push({
      houseNo: household.houseNo,
      headName: household.headName,
      cells,
    });
  }

  const missingRates = [...missing.values()].sort(
    (a, b) => periodKey(a.year, a.month) - periodKey(b.year, b.month),
  );

  return {
    rows,
    missingRates,
    recordingStartsOn: input.recordingStartsOn ?? null,
  };
}

/**
 * Reports domain (ADR 0026–0038). Pure functions only: shared by the report
 * page, the PDF route and the tests, so screen and PDF always agree.
 */
import { formatDateID, isValidISODate } from "./date";
import {
  isPlausibleMonth,
  isPlausibleYear,
  monthKeyOf,
  periodKey,
  periodLabel,
  periodStart,
  rateForPeriod,
  type ArrearsEntry,
  type DuesRow,
  type Rate,
} from "./dues";
import { findRowGap, type ChainBreak } from "./ledger";
import { formatRupiah, roundRupiah } from "./money";
import type { Book, DuesPeriod, LedgerRow } from "./types";

export const REPORT_KINDS = [
  "buku-kas",
  "rekap-iuran",
  "tunggakan",
  "konsolidasi",
] as const;

export type ReportKind = (typeof REPORT_KINDS)[number];

export const REPORT_PERIOD_MODES = ["bulanan", "tahunan", "rentang"] as const;

export type ReportPeriodMode = (typeof REPORT_PERIOD_MODES)[number];

export const REPORT_TABS: ReadonlyArray<{
  kind: ReportKind;
  label: string;
}> = [
  { kind: "buku-kas", label: "Buku Kas" },
  { kind: "rekap-iuran", label: "Rekap Iuran Bulanan" },
  { kind: "tunggakan", label: "Tunggakan" },
  { kind: "konsolidasi", label: "Konsolidasi" },
];

export function reportKindLabel(kind: ReportKind): string {
  return REPORT_TABS.find((tab) => tab.kind === kind)?.label ?? kind;
}

export interface RawReportParams {
  laporan?: string | string[];
  periode?: string | string[];
  tahun?: string | string[];
  bulan?: string | string[];
  dari?: string | string[];
  sampai?: string | string[];
  buku?: string | string[];
}

export interface ReportPeriod {
  mode: ReportPeriodMode;
  year: number;
  month: number;
  /** ISO start date, inclusive. */
  from: string;
  /** ISO end date, inclusive. */
  to: string;
  label: string;
}

export interface ResolvedReportQuery {
  report: ReportKind;
  period: ReportPeriod;
  bookId: string | null;
}

export interface ParsedReportQuery {
  query: ResolvedReportQuery;
  /** Short user-facing note when an invalid range fell back to the default. */
  notice: string | null;
}

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function lastDayOfMonth(year: number, month: number): string {
  const day = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function isPlausibleISODate(value: string): boolean {
  if (!isValidISODate(value)) return false;
  return isPlausibleYear(Number(value.slice(0, 4)));
}

export function defaultReportPeriod(today: string): ReportPeriod {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return {
    mode: "tahunan",
    year,
    month,
    from: `${String(year).padStart(4, "0")}-01-01`,
    to: `${String(year).padStart(4, "0")}-12-31`,
    label: `Tahunan - ${year}`,
  };
}

function periodForMode(
  mode: ReportPeriodMode,
  year: number,
  month: number,
  from: string,
  to: string,
): ReportPeriod {
  if (mode === "tahunan") {
    return {
      mode,
      year,
      month,
      from: `${String(year).padStart(4, "0")}-01-01`,
      to: `${String(year).padStart(4, "0")}-12-31`,
      label: `Tahunan - ${year}`,
    };
  }
  if (mode === "bulanan") {
    return {
      mode,
      year,
      month,
      from: periodStart(year, month),
      to: lastDayOfMonth(year, month),
      label: `Bulanan - ${periodLabel(year, month)}`,
    };
  }
  return {
    mode,
    year,
    month,
    from,
    to,
    label: `${formatDateID(from)} - ${formatDateID(to)}`,
  };
}

/**
 * Resolve URL parameters to a safe report query (ADR 0029). Unknown or invalid
 * values fall back to the default (yearly, running WIB year) without throwing.
 * An impossible range (invalid date or start after end) also falls back to the
 * yearly default and returns a short notice for the page.
 */
export function parseReportParams(
  params: RawReportParams,
  today: string,
): ParsedReportQuery {
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7));

  const reportRaw = first(params.laporan).trim();
  const report: ReportKind = (REPORT_KINDS as readonly string[]).includes(
    reportRaw,
  )
    ? (reportRaw as ReportKind)
    : "buku-kas";

  const modeRaw = first(params.periode).trim();
  const mode: ReportPeriodMode = (REPORT_PERIOD_MODES as readonly string[]).includes(
    modeRaw,
  )
    ? (modeRaw as ReportPeriodMode)
    : "tahunan";

  const yearText = first(params.tahun).trim();
  const year =
    /^\d{4}$/.test(yearText) && isPlausibleYear(Number(yearText))
      ? Number(yearText)
      : currentYear;

  const monthText = first(params.bulan).trim();
  const month =
    /^\d{1,2}$/.test(monthText) && isPlausibleMonth(Number(monthText))
      ? Number(monthText)
      : currentMonth;

  const bookRaw = first(params.buku).trim();
  const bookId = bookRaw ? bookRaw : null;

  if (mode === "tahunan") {
    return {
      query: { report, period: periodForMode("tahunan", year, month, "", ""), bookId },
      notice: null,
    };
  }
  if (mode === "bulanan") {
    return {
      query: { report, period: periodForMode("bulanan", year, month, "", ""), bookId },
      notice: null,
    };
  }

  const fromRaw = first(params.dari).trim();
  const toRaw = first(params.sampai).trim();
  const fallbackPeriod = defaultReportPeriod(today);
  if (!isPlausibleISODate(fromRaw) || !isPlausibleISODate(toRaw)) {
    return {
      query: { report, period: fallbackPeriod, bookId },
      notice: `Rentang tanggal tidak valid; menampilkan periode bawaan (${fallbackPeriod.label}).`,
    };
  }
  if (fromRaw > toRaw) {
    return {
      query: { report, period: fallbackPeriod, bookId },
      notice: `Tanggal mulai lebih besar dari tanggal selesai; menampilkan periode bawaan (${fallbackPeriod.label}).`,
    };
  }
  const endYear = Number(toRaw.slice(0, 4));
  const endMonth = Number(toRaw.slice(5, 7));
  return {
    query: {
      report,
      period: periodForMode("rentang", endYear, endMonth, fromRaw, toRaw),
      bookId,
    },
    notice: null,
  };
}

export function periodModeLabel(mode: ReportPeriodMode): string {
  if (mode === "bulanan") return "Bulanan";
  if (mode === "tahunan") return "Tahunan";
  return "Rentang bebas";
}

/** Switching mode keeps the same year/month context; a range starts as the full year. */
export function switchReportPeriodMode(
  period: ReportPeriod,
  mode: ReportPeriodMode,
): ReportPeriod {
  if (mode === period.mode) return period;
  if (mode === "tahunan") {
    return periodForMode("tahunan", period.year, period.month, "", "");
  }
  if (mode === "bulanan") {
    return periodForMode("bulanan", period.year, period.month, "", "");
  }
  const year = Number(period.to.slice(0, 4));
  return periodForMode(
    "rentang",
    year,
    period.month,
    `${String(year).padStart(4, "0")}-01-01`,
    `${String(year).padStart(4, "0")}-12-31`,
  );
}

/** Query string for a report state; screen links and PDF calls share it. */
export function reportQueryString(input: {
  report: ReportKind;
  period: ReportPeriod;
  bookId?: string | null;
}): string {
  const query = new URLSearchParams();
  query.set("laporan", input.report);
  query.set("periode", input.period.mode);
  if (input.period.mode === "tahunan") {
    query.set("tahun", String(input.period.year));
  } else if (input.period.mode === "bulanan") {
    query.set("tahun", String(input.period.year));
    query.set("bulan", String(input.period.month));
  } else {
    query.set("dari", input.period.from);
    query.set("sampai", input.period.to);
  }
  if (input.bookId) query.set("buku", input.bookId);
  return query.toString();
}

export function reportPageHref(input: {
  report: ReportKind;
  period: ReportPeriod;
  bookId?: string | null;
}): string {
  return `/laporan?${reportQueryString(input)}`;
}

export function reportPdfHref(input: {
  report: ReportKind;
  period: ReportPeriod;
  bookId?: string | null;
}): string {
  return `/laporan/pdf?${reportQueryString(input)}`;
}

/** Book picker fallback shared by the page and the PDF route. */
export function selectReportBook(
  books: readonly Book[],
  requestedId: string | null,
): Book | null {
  if (requestedId) {
    const match = books.find((book) => book.id === requestedId);
    if (match) return match;
  }
  return books.find((book) => book.active) ?? books[0] ?? null;
}

/** Calendar months touched by an inclusive ISO date range, oldest first. */
export function monthsInPeriod(from: string, to: string): DuesPeriod[] {
  if (!isValidISODate(from) || !isValidISODate(to) || from > to) return [];
  const startYear = Number(from.slice(0, 4));
  const startMonth = Number(from.slice(5, 7));
  const endYear = Number(to.slice(0, 4));
  const endMonth = Number(to.slice(5, 7));
  const months: DuesPeriod[] = [];
  let year = startYear;
  let month = startMonth;
  while (periodKey(year, month) <= periodKey(endYear, endMonth)) {
    months.push({ year, month });
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
}

/* -------------------------------------------------------------------------- */
/* Buku Kas (ADR 0031)                                                        */
/* -------------------------------------------------------------------------- */

export interface CashBookReport {
  kind: "buku-kas";
  period: ReportPeriod;
  book: Book | null;
  /** Ledger rows inside the period, in sheet order. */
  transactions: LedgerRow[];
  openingBalance: number;
  closingBalance: number;
  totalIn: number;
  totalOut: number;
  hasTransactions: boolean;
  broken: ChainBreak | null;
  blankRow: number | null;
  hasIntegrityIssue: boolean;
}

/**
 * Opening balance = `Saldo` of the last row dated before the period start
 * (Rp 0 when none). Rows in the period stay in sheet order; closing balance is
 * the last in-period row, or the opening balance when nothing happened.
 */
export function buildCashBookReport(input: {
  book: Book | null;
  period: ReportPeriod;
  rows: readonly LedgerRow[];
  broken: ChainBreak | null;
}): CashBookReport {
  const { book, period, rows, broken } = input;
  let openingBalance = 0;
  for (const row of rows) {
    if (isValidISODate(row.date) && row.date < period.from) {
      openingBalance = row.balance;
    }
  }
  const transactions = rows.filter(
    (row) =>
      isValidISODate(row.date) &&
      row.date >= period.from &&
      row.date <= period.to,
  );
  const totalIn = roundRupiah(
    transactions.reduce((sum, row) => sum + row.amountIn, 0),
  );
  const totalOut = roundRupiah(
    transactions.reduce((sum, row) => sum + row.amountOut, 0),
  );
  const closingBalance =
    transactions.length > 0
      ? transactions[transactions.length - 1].balance
      : openingBalance;
  const blankRow = findRowGap(rows);
  return {
    kind: "buku-kas",
    period,
    book,
    transactions,
    openingBalance,
    closingBalance,
    totalIn,
    totalOut,
    hasTransactions: transactions.length > 0,
    broken,
    blankRow,
    hasIntegrityIssue: broken !== null || blankRow !== null,
  };
}

/* -------------------------------------------------------------------------- */
/* Rekap Iuran Bulanan (ADR 0038)                                             */
/* -------------------------------------------------------------------------- */

export interface LegacyRecapRow {
  rowNumber: number;
  year: number;
  month: number;
  payerCount: number;
  total: number;
  kasRt: number;
  dansos: number;
  seventeen: number;
}

export type RecapSource = "REKAP_LEGACY" | "IURAN";

export interface MonthlyRecapRow {
  year: number;
  month: number;
  source: RecapSource;
  /** Null when a legacy month has no row, or target/variance without a rate. */
  payerCount: number | null;
  target: number | null;
  collected: number | null;
  variance: number | null;
  kasRt: number | null;
  dansos: number | null;
  seventeen: number | null;
  missingData: boolean;
  missingRate: boolean;
}

export interface MonthlyRecapReport {
  kind: "rekap-iuran";
  period: ReportPeriod;
  rows: MonthlyRecapRow[];
  activeHouseholds: number;
  recordingStartsOn: string;
  missingRatePeriods: DuesPeriod[];
  missingLegacyPeriods: DuesPeriod[];
}

function monthCode(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function buildMonthlyRecapReport(input: {
  period: ReportPeriod;
  legacyRows: readonly LegacyRecapRow[];
  duesRows: readonly DuesRow[];
  rates: readonly Rate[];
  activeHouseholds: number;
  recordingStartsOn: string;
}): MonthlyRecapReport {
  const months = monthsInPeriod(input.period.from, input.period.to);
  const boundaryKey = monthKeyOf(input.recordingStartsOn);
  const legacyByMonth = new Map<string, LegacyRecapRow>();
  for (const row of input.legacyRows) {
    if (!isPlausibleMonth(row.month) || !isPlausibleYear(row.year)) continue;
    legacyByMonth.set(monthCode(row.year, row.month), row);
  }
  const duesByMonth = new Map<string, DuesRow[]>();
  for (const row of input.duesRows) {
    const code = monthCode(row.year, row.month);
    const list = duesByMonth.get(code);
    if (list) list.push(row);
    else duesByMonth.set(code, [row]);
  }

  const rows: MonthlyRecapRow[] = [];
  const missingRatePeriods: DuesPeriod[] = [];
  const missingLegacyPeriods: DuesPeriod[] = [];

  for (const { year, month } of months) {
    const key = periodKey(year, month);
    const source: RecapSource =
      boundaryKey !== null && key < boundaryKey ? "REKAP_LEGACY" : "IURAN";
    const rate = rateForPeriod(input.rates, year, month);
    const missingRate = rate === null;
    if (missingRate) missingRatePeriods.push({ year, month });
    const target = rate ? input.activeHouseholds * rate.total : null;

    if (source === "REKAP_LEGACY") {
      const legacy = legacyByMonth.get(monthCode(year, month));
      if (!legacy) {
        missingLegacyPeriods.push({ year, month });
        rows.push({
          year,
          month,
          source,
          payerCount: null,
          target: null,
          collected: null,
          variance: null,
          kasRt: null,
          dansos: null,
          seventeen: null,
          missingData: true,
          missingRate,
        });
        continue;
      }
      const collected = roundRupiah(legacy.total);
      rows.push({
        year,
        month,
        source,
        payerCount: legacy.payerCount,
        target,
        collected,
        variance: target === null ? null : roundRupiah(collected - target),
        kasRt: legacy.kasRt,
        dansos: legacy.dansos,
        seventeen: legacy.seventeen,
        missingData: false,
        missingRate,
      });
      continue;
    }

    const monthRows = duesByMonth.get(monthCode(year, month)) ?? [];
    const payerCount = new Set(monthRows.map((row) => row.householdId)).size;
    const collected = roundRupiah(
      monthRows.reduce((sum, row) => sum + row.amount, 0),
    );
    let kasRt = 0;
    let dansos = 0;
    let seventeen = 0;
    for (const row of monthRows) {
      const rowRate =
        input.rates.find((item) => item.id === row.rateId) ??
        rateForPeriod(input.rates, row.year, row.month);
      if (!rowRate) continue;
      kasRt += rowRate.kasRt;
      dansos += rowRate.dansos;
      seventeen += rowRate.seventeen;
    }
    rows.push({
      year,
      month,
      source,
      payerCount,
      target,
      collected,
      variance: target === null ? null : roundRupiah(collected - target),
      kasRt: roundRupiah(kasRt),
      dansos: roundRupiah(dansos),
      seventeen: roundRupiah(seventeen),
      missingData: false,
      missingRate,
    });
  }

  return {
    kind: "rekap-iuran",
    period: input.period,
    rows,
    activeHouseholds: input.activeHouseholds,
    recordingStartsOn: input.recordingStartsOn,
    missingRatePeriods,
    missingLegacyPeriods,
  };
}

/* -------------------------------------------------------------------------- */
/* Tunggakan (ADR 0032, 0033)                                                 */
/* -------------------------------------------------------------------------- */

export interface ArrearsReport {
  kind: "tunggakan";
  period: ReportPeriod;
  /** Calendar year taken from the period end date. */
  year: number;
  entries: ArrearsEntry[];
  totalArrears: number;
  unpaidCount: number;
  missingRates: DuesPeriod[];
  recordingStartsOn: string | null;
  today: string;
}

/* -------------------------------------------------------------------------- */
/* Konsolidasi (ADR 0034)                                                     */
/* -------------------------------------------------------------------------- */

export interface ConsolidationBookRow {
  book: Book;
  balance: number;
  broken: ChainBreak | null;
  blankRow: number | null;
}

export interface ConsolidationReport {
  kind: "konsolidasi";
  period: ReportPeriod;
  /** Reference date: last day of the report period. */
  asOf: string;
  rows: ConsolidationBookRow[];
  total: number;
  hasIntegrityIssue: boolean;
}

/** Balance of the last row dated on or before `asOf`; Rp 0 when none. */
export function balanceAsOf(rows: readonly LedgerRow[], asOf: string): number {
  let balance = 0;
  for (const row of rows) {
    if (isValidISODate(row.date) && row.date <= asOf) {
      balance = row.balance;
    }
  }
  return balance;
}

export function buildConsolidationReport(input: {
  period: ReportPeriod;
  books: ReadonlyArray<{
    book: Book;
    rows: readonly LedgerRow[];
    broken: ChainBreak | null;
  }>;
}): ConsolidationReport {
  const asOf = input.period.to;
  const rows: ConsolidationBookRow[] = input.books.map((item) => ({
    book: item.book,
    balance: balanceAsOf(item.rows, asOf),
    broken: item.broken,
    blankRow: findRowGap(item.rows),
  }));
  const total = roundRupiah(rows.reduce((sum, row) => sum + row.balance, 0));
  return {
    kind: "konsolidasi",
    period: input.period,
    asOf,
    rows,
    total,
    hasIntegrityIssue: rows.some(
      (row) => row.broken !== null || row.blankRow !== null,
    ),
  };
}

export type ReportData =
  | CashBookReport
  | MonthlyRecapReport
  | ArrearsReport
  | ConsolidationReport;

/** Tunggakan year = calendar year of the period end date (ADR 0033). */
export function arrearsReportYear(period: ReportPeriod): number {
  return Number(period.to.slice(0, 4));
}

/**
 * Filename for the PDF download (ASCII, safe). Examples:
 * `laporan-buku-kas-tahunan-2026.pdf`, `laporan-tunggakan-2026.pdf`.
 */
export function reportPdfFilename(
  report: ReportKind,
  period: ReportPeriod,
  arrearsYear?: number,
): string {
  if (report === "tunggakan") {
    const year = arrearsYear ?? arrearsReportYear(period);
    return `laporan-tunggakan-${year}.pdf`;
  }
  let segment: string;
  if (period.mode === "tahunan") {
    segment = `tahunan-${period.year}`;
  } else if (period.mode === "bulanan") {
    segment = `bulanan-${period.year}-${String(period.month).padStart(2, "0")}`;
  } else {
    segment = `rentang-${period.from}-${period.to}`;
  }
  const safe = `laporan-${report}-${segment}`.replace(/[^a-zA-Z0-9._-]/g, "-");
  return `${safe}.pdf`;
}

/* -------------------------------------------------------------------------- */
/* Small shared helpers                                                       */
/* -------------------------------------------------------------------------- */

export interface ReportBlockingIssue {
  code: "no_books" | "ledger_broken" | "ledger_blank_row";
  message: string;
}

/**
 * Heavy data problem that must stop PDF generation (ADR 0036). Shared by the
 * page (to explain why the button is disabled) and the PDF route (to reject).
 */
export function reportPdfBlockReason(
  report: ReportData,
): ReportBlockingIssue | null {
  if (report.kind === "buku-kas") {
    if (!report.book) {
      return {
        code: "no_books",
        message: "Belum ada buku kas yang bisa dilaporkan.",
      };
    }
    if (report.broken) {
      return {
        code: "ledger_broken",
        message: `Laporan tidak dapat dibuat karena saldo buku ${report.book.name} tidak berurutan pada baris ${report.broken.rowNumber} (tertulis ${formatRupiah(report.broken.actual)}, seharusnya ${formatRupiah(report.broken.expected)}). Perbaiki baris itu di spreadsheet lalu coba lagi.`,
      };
    }
    if (report.blankRow !== null) {
      return {
        code: "ledger_blank_row",
        message: `Laporan tidak dapat dibuat karena ada baris kosong di nomor ${report.blankRow} pada buku ${report.book.name}. Hapus baris kosong itu di spreadsheet lalu coba lagi.`,
      };
    }
    return null;
  }
  if (report.kind === "konsolidasi") {
    for (const row of report.rows) {
      if (row.broken) {
        return {
          code: "ledger_broken",
          message: `Laporan tidak dapat dibuat karena saldo buku ${row.book.name} tidak berurutan pada baris ${row.broken.rowNumber} (tertulis ${formatRupiah(row.broken.actual)}, seharusnya ${formatRupiah(row.broken.expected)}). Perbaiki baris itu di spreadsheet lalu coba lagi.`,
        };
      }
      if (row.blankRow !== null) {
        return {
          code: "ledger_blank_row",
          message: `Laporan tidak dapat dibuat karena ada baris kosong di nomor ${row.blankRow} pada buku ${row.book.name}. Hapus baris kosong itu di spreadsheet lalu coba lagi.`,
        };
      }
    }
  }
  return null;
}



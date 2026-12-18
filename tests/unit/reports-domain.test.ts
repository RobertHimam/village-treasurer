import { describe, expect, it } from "vitest";
import type { DuesRow, Rate } from "@/lib/domain/dues";
import {
  arrearsReportYear,
  balanceAsOf,
  buildCashBookReport,
  buildConsolidationReport,
  buildMonthlyRecapReport,
  monthsInPeriod,
  parseReportParams,
  periodModeLabel,
  reportPageHref,
  reportPdfBlockReason,
  reportPdfFilename,
  reportPdfHref,
  reportQueryString,
  selectReportBook,
  switchReportPeriodMode,
  type LegacyRecapRow,
  type ReportPeriod,
} from "@/lib/domain/reports";
import type { Book, LedgerRow } from "@/lib/domain/types";

const TODAY = "2026-12-18";

function book(id: string, name: string, active = true): Book {
  return {
    id,
    name,
    tab: name.toUpperCase(),
    description: "",
    active,
  };
}

function ledgerRow(
  rowNumber: number,
  date: string,
  amountIn: number,
  amountOut: number,
  balance: number,
  description = `Baris ${rowNumber}`,
): LedgerRow {
  return {
    rowNumber,
    date,
    description,
    amountIn,
    amountOut,
    balance,
    id: `id-${rowNumber}`,
  };
}

const RATE_2026: Rate = {
  id: "rate-2026",
  year: 2026,
  effectiveFrom: "2026-01-01",
  total: 65000,
  kasRt: 57000,
  dansos: 5000,
  seventeen: 3000,
};

function legacyRow(
  month: number,
  payerCount: number,
  total: number,
  year = 2026,
): LegacyRecapRow {
  return {
    rowNumber: month + 1,
    year,
    month,
    payerCount,
    total,
    kasRt: total - 8000 * payerCount,
    dansos: 5000 * payerCount,
    seventeen: 3000 * payerCount,
  };
}

function duesRow(
  householdId: string,
  year: number,
  month: number,
  amount = 65000,
  rateId = RATE_2026.id,
  id = `${householdId}-${year}-${month}`,
): DuesRow {
  return {
    id,
    receiptNo: "KT-202612-0001",
    householdId,
    date: "2026-12-05",
    year,
    month,
    amount,
    rateId,
    recordedBy: "bendahara@example.com",
    rowNumber: 2,
  };
}

describe("Report period parsing and URL helpers (ADR 0029)", () => {
  it("defaults to the running WIB year in yearly mode with the cash book tab", () => {
    const parsed = parseReportParams({}, TODAY);
    expect(parsed.notice).toBeNull();
    expect(parsed.query.report).toBe("buku-kas");
    expect(parsed.query.bookId).toBeNull();
    expect(parsed.query.period).toMatchObject({
      mode: "tahunan",
      year: 2026,
      from: "2026-01-01",
      to: "2026-12-31",
      label: "Tahunan - 2026",
    });
  });

  it("resolves a monthly period and the last day of the month", () => {
    const feb = parseReportParams(
      { laporan: "rekap-iuran", periode: "bulanan", tahun: "2025", bulan: "2" },
      TODAY,
    );
    expect(feb.query.report).toBe("rekap-iuran");
    expect(feb.query.period.from).toBe("2025-02-01");
    expect(feb.query.period.to).toBe("2025-02-28");
    expect(feb.query.period.label).toBe("Bulanan - Februari 2025");

    const leap = parseReportParams(
      { periode: "bulanan", tahun: "2024", bulan: "2" },
      TODAY,
    );
    expect(leap.query.period.to).toBe("2024-02-29");
  });

  it("resolves a free range inclusively and lists overlapping months", () => {
    const parsed = parseReportParams(
      {
        laporan: "konsolidasi",
        periode: "rentang",
        dari: "2025-11-15",
        sampai: "2026-02-02",
        buku: "book-1",
      },
      TODAY,
    );
    expect(parsed.notice).toBeNull();
    expect(parsed.query.report).toBe("konsolidasi");
    expect(parsed.query.bookId).toBe("book-1");
    expect(parsed.query.period).toMatchObject({
      mode: "rentang",
      from: "2025-11-15",
      to: "2026-02-02",
      label: "15/11/2025 - 02/02/2026",
    });
    expect(monthsInPeriod("2025-11-15", "2026-02-02")).toEqual([
      { year: 2025, month: 11 },
      { year: 2025, month: 12 },
      { year: 2026, month: 1 },
      { year: 2026, month: 2 },
    ]);
    expect(arrearsReportYear(parsed.query.period)).toBe(2026);
  });

  it("falls back safely for unknown or invalid values without failing", () => {
    const parsed = parseReportParams(
      {
        laporan: "gaji",
        periode: "harian",
        tahun: "9999",
        bulan: "13",
      },
      TODAY,
    );
    expect(parsed.query.report).toBe("buku-kas");
    expect(parsed.query.period.mode).toBe("tahunan");
    expect(parsed.query.period.year).toBe(2026);
    expect(parsed.notice).toBeNull();

    const badYear = parseReportParams(
      { periode: "bulanan", tahun: "abcd", bulan: "0" },
      TODAY,
    );
    expect(badYear.query.period.year).toBe(2026);
    expect(badYear.query.period.month).toBe(12);
  });

  it("returns to the yearly default with a short notice for an impossible range", () => {
    const backwards = parseReportParams(
      { laporan: "tunggakan", periode: "rentang", dari: "2026-09-30", sampai: "2026-07-01" },
      TODAY,
    );
    expect(backwards.query.period).toMatchObject({
      mode: "tahunan",
      year: 2026,
      label: "Tahunan - 2026",
    });
    expect(backwards.notice).toContain("lebih besar");

    for (const bad of [
      { dari: "2026-02-30", sampai: "2026-03-01" },
      { dari: "", sampai: "2026-03-01" },
      { dari: "2026-01-01", sampai: "abc" },
      { dari: "1999-01-01", sampai: "2026-01-01" },
    ]) {
      const parsed = parseReportParams(
        { periode: "rentang", ...bad },
        TODAY,
      );
      expect(parsed.query.period.mode, JSON.stringify(bad)).toBe("tahunan");
      expect(parsed.notice, JSON.stringify(bad)).toContain("tidak valid");
    }
  });

  it("builds the same query string for screen links and PDF downloads", () => {
    const period: ReportPeriod = {
      mode: "bulanan",
      year: 2026,
      month: 12,
      from: "2026-12-01",
      to: "2026-12-31",
      label: "Bulanan - Desember 2026",
    };
    const input = { report: "rekap-iuran" as const, period, bookId: "book-9" };
    expect(reportQueryString(input)).toBe(
      "laporan=rekap-iuran&periode=bulanan&tahun=2026&bulan=12&buku=book-9",
    );
    expect(reportPageHref(input)).toBe(
      "/laporan?laporan=rekap-iuran&periode=bulanan&tahun=2026&bulan=12&buku=book-9",
    );
    expect(reportPdfHref(input)).toBe(
      "/laporan/pdf?laporan=rekap-iuran&periode=bulanan&tahun=2026&bulan=12&buku=book-9",
    );

    const range: ReportPeriod = {
      mode: "rentang",
      year: 2026,
      month: 9,
      from: "2026-07-01",
      to: "2026-09-30",
      label: "01/07/2026 - 30/09/2026",
    };
    expect(reportQueryString({ report: "konsolidasi", period: range })).toBe(
      "laporan=konsolidasi&periode=rentang&dari=2026-07-01&sampai=2026-09-30",
    );
  });

  it("switches period mode while keeping the same year context", () => {
    const yearly = parseReportParams({ tahun: "2025" }, TODAY).query.period;
    expect(periodModeLabel("rentang")).toBe("Rentang bebas");

    const monthly = switchReportPeriodMode(yearly, "bulanan");
    expect(monthly.mode).toBe("bulanan");
    expect(monthly.year).toBe(2025);
    expect(monthly.month).toBe(12);

    const range = switchReportPeriodMode(yearly, "rentang");
    expect(range.mode).toBe("rentang");
    expect(range.from).toBe("2025-01-01");
    expect(range.to).toBe("2025-12-31");

    expect(switchReportPeriodMode(range, "tahunan").label).toBe("Tahunan - 2025");
  });

  it("selects the requested book, then the first active, then the first", () => {
    const books = [
      book("b1", "Lama", false),
      book("b2", "Kas RT", true),
      book("b3", "Kas 17-an", true),
    ];
    expect(selectReportBook(books, "b1")?.id).toBe("b1");
    expect(selectReportBook(books, "unknown")?.id).toBe("b2");
    expect(
      selectReportBook([book("b1", "Lama", false), book("b2", "Nonaktif", false)], null)
        ?.id,
    ).toBe("b1");
    expect(selectReportBook([], null)).toBeNull();
  });
});

describe("Buku Kas report domain (ADR 0031)", () => {
  const period: ReportPeriod = {
    mode: "bulanan",
    year: 2026,
    month: 2,
    from: "2026-02-01",
    to: "2026-02-28",
    label: "Bulanan - Februari 2026",
  };
  const rows = [
    ledgerRow(2, "2026-01-15", 1000000, 0, 1000000),
    ledgerRow(3, "2026-01-31", 200000, 0, 1200000),
    ledgerRow(4, "2026-02-01", 500000, 0, 1700000),
    ledgerRow(5, "2026-02-10", 0, 200000, 1500000),
    ledgerRow(6, "2026-02-28", 100000, 0, 1600000),
    ledgerRow(7, "2026-03-01", 0, 50000, 1550000),
  ];

  it("uses the last balance before the period as opening and keeps inclusive rows", () => {
    const report = buildCashBookReport({
      book: book("b1", "Kas RT"),
      period,
      rows,
      broken: null,
    });
    expect(report.openingBalance).toBe(1200000);
    expect(report.transactions.map((row) => row.rowNumber)).toEqual([4, 5, 6]);
    expect(report.totalIn).toBe(600000);
    expect(report.totalOut).toBe(200000);
    expect(report.closingBalance).toBe(1600000);
    expect(report.hasTransactions).toBe(true);
    expect(report.hasIntegrityIssue).toBe(false);
    expect(reportPdfBlockReason(report)).toBeNull();
  });

  it("keeps the opening row when a period has no transactions", () => {
    const report = buildCashBookReport({
      book: book("b1", "Kas RT"),
      period: { ...period, from: "2025-01-01", to: "2025-01-31" },
      rows,
      broken: null,
    });
    expect(report.openingBalance).toBe(0);
    expect(report.transactions).toEqual([]);
    expect(report.closingBalance).toBe(0);
    expect(report.hasTransactions).toBe(false);
  });

  it("flags a broken chain and blank rows and explains why PDF is refused", () => {
    const broken = buildCashBookReport({
      book: book("b1", "Kas RT"),
      period,
      rows: [rows[0], { ...rows[1], rowNumber: 5 }],
      broken: { rowNumber: 5, expected: 1200000, actual: 1250000 },
    });
    expect(broken.hasIntegrityIssue).toBe(true);
    expect(broken.blankRow).toBe(3);
    const reason = reportPdfBlockReason(broken);
    expect(reason?.code).toBe("ledger_broken");
    expect(reason?.message).toContain("Kas RT");
    expect(reason?.message).toContain("Rp 1.250.000");

    const gapOnly = buildCashBookReport({
      book: book("b1", "Kas RT"),
      period,
      rows: [rows[0], { ...rows[1], rowNumber: 4 }],
      broken: null,
    });
    const gapReason = reportPdfBlockReason(gapOnly);
    expect(gapReason?.code).toBe("ledger_blank_row");
    expect(gapReason?.message).toContain("baris kosong di nomor 3");

    const noBook = buildCashBookReport({
      book: null,
      period,
      rows: [],
      broken: null,
    });
    expect(reportPdfBlockReason(noBook)?.code).toBe("no_books");
  });
});

describe("Rekap Iuran Bulanan report domain (ADR 0038)", () => {
  const period = parseReportParams({ tahun: "2026" }, TODAY).query.period;

  it("uses REKAP_LEGACY before mulai_catat_per_kk and IURAN from the boundary month", () => {
    const legacy = [legacyRow(1, 80, 5000000)];
    const dues = [
      duesRow("kk-a", 2026, 12),
      duesRow("kk-b", 2026, 12),
      duesRow("kk-a", 2026, 12, 65000, RATE_2026.id, "dup-month"),
      duesRow("kk-c", 2026, 11),
    ];
    const report = buildMonthlyRecapReport({
      period,
      legacyRows: legacy,
      duesRows: dues,
      rates: [RATE_2026],
      activeHouseholds: 97,
      recordingStartsOn: "2026-12-01",
    });

    expect(report.rows).toHaveLength(12);
    expect(report.rows.map((row) => row.source)).toEqual([
      "REKAP_LEGACY",
      "REKAP_LEGACY",
      "REKAP_LEGACY",
      "REKAP_LEGACY",
      "REKAP_LEGACY",
      "REKAP_LEGACY",
      "REKAP_LEGACY",
      "REKAP_LEGACY",
      "REKAP_LEGACY",
      "REKAP_LEGACY",
      "REKAP_LEGACY",
      "IURAN",
    ]);

    const jan = report.rows[0];
    expect(jan).toMatchObject({
      source: "REKAP_LEGACY",
      payerCount: 80,
      collected: 5000000,
      target: 97 * 65000,
      variance: 5000000 - 97 * 65000,
      kasRt: 5000000 - 8000 * 80,
      dansos: 400000,
      seventeen: 240000,
      missingData: false,
      missingRate: false,
    });

    const feb = report.rows[1];
    expect(feb.missingData).toBe(true);
    expect(feb.payerCount).toBeNull();
    expect(feb.target).toBeNull();
    expect(feb.collected).toBeNull();
    expect(feb.variance).toBeNull();
    expect(feb.kasRt).toBeNull();
    expect(report.missingLegacyPeriods).toHaveLength(10);
    expect(report.missingLegacyPeriods[0]).toEqual({ year: 2026, month: 2 });

    const dec = report.rows[11];
    expect(dec).toMatchObject({
      source: "IURAN",
      payerCount: 2,
      // Two unique KK, three rows: collected follows the sum of Nominal.
      collected: 195000,
      target: 97 * 65000,
      variance: 195000 - 97 * 65000,
      kasRt: 171000,
      dansos: 15000,
      seventeen: 9000,
      missingData: false,
      missingRate: false,
    });
    expect(report.missingRatePeriods).toEqual([]);
  });

  it("changes the source boundary automatically when mulai_catat_per_kk changes", () => {
    const report = buildMonthlyRecapReport({
      period,
      legacyRows: [legacyRow(6, 50, 3250000), legacyRow(7, 40, 2600000)],
      duesRows: [duesRow("kk-a", 2026, 7)],
      rates: [RATE_2026],
      activeHouseholds: 97,
      recordingStartsOn: "2026-07-01",
    });
    expect(report.rows[5]).toMatchObject({ source: "REKAP_LEGACY", payerCount: 50 });
    expect(report.rows[6]).toMatchObject({
      source: "IURAN",
      payerCount: 1,
      collected: 65000,
    });
  });

  it("keeps collected figures but blanks target and variance when a rate is missing", () => {
    const report = buildMonthlyRecapReport({
      period,
      legacyRows: [legacyRow(1, 80, 5000000)],
      duesRows: [duesRow("kk-a", 2026, 12)],
      rates: [],
      activeHouseholds: 97,
      recordingStartsOn: "2026-12-01",
    });
    expect(report.missingRatePeriods).toHaveLength(12);
    const jan = report.rows[0];
    expect(jan.collected).toBe(5000000);
    expect(jan.target).toBeNull();
    expect(jan.variance).toBeNull();
    expect(jan.missingRate).toBe(true);
    const dec = report.rows[11];
    expect(dec.collected).toBe(65000);
    expect(dec.target).toBeNull();
    expect(dec.variance).toBeNull();
    expect(dec.missingRate).toBe(true);
    // The legacy month without a row still says "tidak ada data" everywhere.
    expect(report.rows[1].collected).toBeNull();
  });

  it("falls back to the period rate when an IURAN row rateId is unknown", () => {
    const report = buildMonthlyRecapReport({
      period,
      legacyRows: [],
      duesRows: [duesRow("kk-a", 2026, 12, 65000, "missing-rate-id")],
      rates: [RATE_2026],
      activeHouseholds: 97,
      recordingStartsOn: "2026-12-01",
    });
    expect(report.rows[11].kasRt).toBe(57000);
    expect(report.rows[11].dansos).toBe(5000);
    expect(report.rows[11].seventeen).toBe(3000);
  });

  it("only lists months overlapping a free range", () => {
    const range = parseReportParams(
      { periode: "rentang", dari: "2026-07-15", sampai: "2026-09-10" },
      TODAY,
    ).query.period;
    const report = buildMonthlyRecapReport({
      period: range,
      legacyRows: [],
      duesRows: [],
      rates: [RATE_2026],
      activeHouseholds: 97,
      recordingStartsOn: "2026-12-01",
    });
    expect(report.rows.map((row) => row.month)).toEqual([7, 8, 9]);
  });
});

describe("Konsolidasi report domain (ADR 0034)", () => {
  const books = [
    book("b1", "Kas RT"),
    book("b2", "Kas DANSOS", false),
    book("b3", "Kas 17-an"),
  ];
  const ledgers = [
    {
      book: books[0],
      rows: [
        ledgerRow(2, "2026-01-01", 1000000, 0, 1000000),
        ledgerRow(3, "2026-12-31", 0, 250000, 750000),
        ledgerRow(4, "2027-01-02", 0, 100000, 650000),
      ],
      broken: null,
    },
    {
      book: books[1],
      rows: [ledgerRow(2, "2026-06-01", 500000, 0, 500000)],
      broken: null,
    },
    {
      book: books[2],
      rows: [ledgerRow(2, "2027-01-05", 300000, 0, 300000)],
      broken: null,
    },
  ];

  it("takes the last balance on or before the reference date and totals all books", () => {
    expect(balanceAsOf(ledgers[0].rows, "2026-12-31")).toBe(750000);
    expect(balanceAsOf(ledgers[0].rows, "2025-12-31")).toBe(0);
    expect(balanceAsOf(ledgers[2].rows, "2026-12-31")).toBe(0);

    const period = parseReportParams({ tahun: "2026" }, TODAY).query.period;
    const report = buildConsolidationReport({ period, books: ledgers });
    expect(report.asOf).toBe("2026-12-31");
    expect(report.rows.map((row) => row.balance)).toEqual([750000, 500000, 0]);
    expect(report.total).toBe(1250000);
    expect(report.hasIntegrityIssue).toBe(false);
    expect(reportPdfBlockReason(report)).toBeNull();
  });

  it("uses the period end date for monthly and range reports", () => {
    const monthly = parseReportParams(
      { periode: "bulanan", tahun: "2026", bulan: "6" },
      TODAY,
    ).query.period;
    expect(buildConsolidationReport({ period: monthly, books: ledgers }).asOf).toBe(
      "2026-06-30",
    );
    const range = parseReportParams(
      { periode: "rentang", dari: "2026-05-01", sampai: "2026-06-15" },
      TODAY,
    ).query.period;
    expect(buildConsolidationReport({ period: range, books: ledgers }).asOf).toBe(
      "2026-06-15",
    );
  });

  it("reports broken chains or blank rows and refuses PDF with the book name", () => {
    const period = parseReportParams({ tahun: "2026" }, TODAY).query.period;
    const report = buildConsolidationReport({
      period,
      books: [
        {
          ...ledgers[0],
          broken: { rowNumber: 3, expected: 1000000, actual: 900000 },
        },
        {
          book: books[1],
          rows: [ledgerRow(2, "2026-06-01", 500000, 0, 500000), ledgerRow(4, "2026-07-01", 0, 0, 500000)],
          broken: null,
        },
      ],
    });
    expect(report.hasIntegrityIssue).toBe(true);
    const reason = reportPdfBlockReason(report);
    expect(reason?.code).toBe("ledger_broken");
    expect(reason?.message).toContain("Kas RT");

    const gapReport = buildConsolidationReport({
      period,
      books: [
        {
          book: books[1],
          rows: [ledgerRow(2, "2026-06-01", 500000, 0, 500000), ledgerRow(4, "2026-07-01", 0, 0, 500000)],
          broken: null,
        },
      ],
    });
    expect(reportPdfBlockReason(gapReport)?.code).toBe("ledger_blank_row");
    expect(reportPdfBlockReason(gapReport)?.message).toContain("Kas DANSOS");
  });
});

describe("PDF filename helper", () => {
  const yearly = parseReportParams({ tahun: "2026" }, TODAY).query.period;
  const monthly = parseReportParams(
    { periode: "bulanan", tahun: "2026", bulan: "12" },
    TODAY,
  ).query.period;
  const range = parseReportParams(
    { periode: "rentang", dari: "2026-07-01", sampai: "2026-09-30" },
    TODAY,
  ).query.period;

  it("uses the approved ASCII naming pattern", () => {
    expect(reportPdfFilename("buku-kas", yearly)).toBe(
      "laporan-buku-kas-tahunan-2026.pdf",
    );
    expect(reportPdfFilename("rekap-iuran", monthly)).toBe(
      "laporan-rekap-iuran-bulanan-2026-12.pdf",
    );
    expect(reportPdfFilename("konsolidasi", range)).toBe(
      "laporan-konsolidasi-rentang-2026-07-01-2026-09-30.pdf",
    );
    expect(reportPdfFilename("tunggakan", yearly)).toBe(
      "laporan-tunggakan-2026.pdf",
    );
    // Range July 2025–June 2026 uses the report year (2026) for Tunggakan.
    expect(
      reportPdfFilename("tunggakan", parseReportParams(
        { periode: "rentang", dari: "2025-07-01", sampai: "2026-06-30" },
        TODAY,
      ).query.period),
    ).toBe("laporan-tunggakan-2026.pdf");
  });
});

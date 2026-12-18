import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ArrearsReportView,
  CashBookReportView,
  ConsolidationReportView,
  RecapReportView,
} from "@/components/reports/report-views";
import { ReportDownloadButton } from "@/components/reports/report-download-button";
import {
  buildCashBookReport,
  buildConsolidationReport,
  buildMonthlyRecapReport,
  parseReportParams,
  type ArrearsReport,
  type LegacyRecapRow,
} from "@/lib/domain/reports";
import type { Rate } from "@/lib/domain/dues";
import type { Book, LedgerRow, Role } from "@/lib/domain/types";

const root = process.cwd();
const read = (relative: string) =>
  readFileSync(path.join(root, relative), "utf8");

function book(name: string, active = true): Book {
  return { id: `id-${name}`, name, tab: name.toUpperCase(), description: "", active };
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

const FEB_2026 = parseReportParams(
  { periode: "bulanan", tahun: "2026", bulan: "2" },
  "2026-12-18",
).query.period;

function ledgerRow(
  rowNumber: number,
  date: string,
  description: string,
  amountIn: number,
  amountOut: number,
  balance: number,
): LedgerRow {
  return {
    rowNumber,
    date,
    description,
    amountIn,
    amountOut,
    balance,
    id: `secret-${rowNumber}`,
  };
}

describe("Laporan menu and sidebar (ADR 0030, 0037)", () => {
  const nav = read("components/shell/navigation.tsx");

  it("adds a Laporan group after Iuran and before Data with one item", () => {
    const iuranAt = nav.indexOf('label: "Iuran"');
    const laporanAt = nav.indexOf('label: "Laporan"');
    const dataAt = nav.indexOf('label: "Data"');
    expect(iuranAt).toBeGreaterThan(0);
    expect(laporanAt).toBeGreaterThan(iuranAt);
    expect(dataAt).toBeGreaterThan(laporanAt);
    expect(nav).toContain('href: "/laporan"');
    expect(nav.match(/href: "\/laporan"/g)?.length).toBe(1);
  });
});

describe("/laporan page contract (ADR 0026–0038)", () => {
  const page = read("app/(app)/laporan/page.tsx");

  it("requires login, supports demo mode and maps page errors", () => {
    expect(page).toContain("await requireUser()");
    expect(page).toContain("getReportData");
    expect(page).toContain("isGoogleConfigured()");
    expect(page).toContain("isDemoMode()");
    expect(page).toContain("toPageError(error)");
    expect(page).toContain("SetupNotice");
  });

  it("keeps every state in the URL and has the four tabs", () => {
    expect(page).toContain("REPORT_TABS");
    expect(page).toContain("Segmented");
    expect(page).toContain('name="laporan"');
    expect(page).toContain('name="periode"');
    expect(page).toContain('name="tahun"');
    expect(page).toContain('name="bulan"');
    expect(page).toContain('name="dari"');
    expect(page).toContain('name="sampai"');
    expect(page).toContain('name="buku"');
    expect(page).toContain('method="get"');
    expect(page).toContain('action="/laporan"');
    expect(page).toContain("ReportDownloadButton");
    expect(page).toContain("key={pdfHref}");
    expect(page).toContain('<h2 className="text-sm font-semibold">Filter laporan</h2>');
    expect(page).toContain("reportPdfHref");
    expect(page).toContain("PDF belum tersedia");
    expect(page).toContain("Periode dikembalikan ke bawaan");
  });

  it("offers the book picker for Buku Kas including inactive books", () => {
    expect(page).toContain('query.report === "buku-kas"');
    expect(page).toContain("(nonaktif)");
    expect(page).toContain("Buku ini nonaktif");
  });

  it("is read-only: no server action imports or write controls", () => {
    expect(page).not.toContain("app/actions");
    expect(page).not.toContain("WriteTrigger");
    expect(page).not.toContain("WritePanel");
    expect(page).not.toContain("canWrite");
    expect(page).not.toContain("requireBendahara");
  });

  it("lets both roles download (no role gate around the PDF button)", () => {
    expect(page).toContain("<ReportDownloadButton");
    expect(page).not.toMatch(/ReportDownloadButton[\s\S]{0,200}user\.role/);
    const roles: Role[] = ["bendahara", "ketua_rt"];
    expect(roles).toHaveLength(2);
  });
});

describe("ReportDownloadButton contract", () => {
  const button = read("components/reports/report-download-button.tsx");

  it("fetches the PDF route, downloads a named file and announces errors", () => {
    expect(button).toContain('"use client"');
    expect(button).toContain("fetch(href");
    expect(button).toContain('cache: "no-store"');
    expect(button).toContain('credentials: "same-origin"');
    expect(button).toContain("Content-Disposition");
    expect(button).toContain("application/pdf");
    expect(button).toContain("Sesi mungkin sudah berakhir");
    expect(button).toContain("filename");
    expect(button).toContain("URL.createObjectURL");
    expect(button).toContain("link.download");
    expect(button).toContain('role="alert"');
    expect(button).toContain("Unduh PDF");
    expect(button).toContain("min-h-11");
    expect(button).toContain("disabled={loading || Boolean(disabledReason)}");
  });

  it("clears the old error whenever the download target changes", () => {
    expect(button).toContain("useEffect");
    expect(button).toMatch(
      /useEffect\(\(\) => \{\s*setError\(null\);\s*\}, \[href\]\)/,
    );
  });

  it("renders a 44px download button and disables it with a reason", () => {
    const html = renderToStaticMarkup(
      createElement(ReportDownloadButton, {
        href: "/laporan/pdf?laporan=buku-kas&tahun=2026",
      }),
    );
    expect(html).toContain("Unduh PDF");
    expect(html).toContain("min-h-11");
    expect(html).not.toContain('disabled=""');

    const disabled = renderToStaticMarkup(
      createElement(ReportDownloadButton, {
        href: "/laporan/pdf?laporan=buku-kas&tahun=2026",
        disabledReason: "Data rusak",
      }),
    );
    expect(disabled).toContain('disabled=""');
    expect(disabled).toContain('title="Data rusak"');
  });
});

describe("report views: accessibility, phone cards and table content", () => {
  it("Buku Kas has summary, opening row, 5 columns and integrity alerts", () => {
    const report = buildCashBookReport({
      book: book("Kas RT"),
      period: FEB_2026,
      rows: [
        ledgerRow(2, "2026-01-31", "Saldo awal", 0, 0, 1200000),
        ledgerRow(3, "2026-02-01", "Iuran warga", 500000, 0, 1700000),
      ],
      broken: null,
    });
    const html = renderToStaticMarkup(
      createElement(CashBookReportView, { report }),
    );
    for (const text of [
      "Saldo Awal",
      "Total Masuk",
      "Total Keluar",
      "Saldo Akhir",
      "Tanggal",
      "Nama Kegiatan",
      "Pemasukan",
      "Pengeluaran",
      "Saldo",
      "01/02/2026",
      "Iuran warga",
      "Rp 1.200.000",
      "Rp 1.700.000",
      "Buku kas Kas RT periode Bulanan - Februari 2026",
    ]) {
      expect(html, text).toContain(text);
    }
    expect(html).toContain("<caption");
    expect(html).toContain("sm:hidden");
    expect(html).toContain("hidden overflow-x-auto sm:block");
    expect(html).toContain("<th ");
    expect(html).toMatch(/scope="col"/);
    expect(html).toMatch(/scope="row"/);
    expect(html).toContain(">Kas RT</h3>");
    expect(html).toContain(">Saldo</p>");
    expect(html).toContain("hidden sm:inline");
    expect(html).toContain("Bila tabel terpotong, geser ke samping.");
    expect(html).not.toContain("secret-");

    const brokenHtml = renderToStaticMarkup(
      createElement(CashBookReportView, {
        report: {
          ...report,
          broken: { rowNumber: 3, expected: 1200000, actual: 1250000 },
          hasIntegrityIssue: true,
        },
      }),
    );
    expect(brokenHtml).toContain("Saldo tidak berurutan");
    expect(brokenHtml).toContain("Baris 3");
    expect(brokenHtml).toContain("PDF laporan tidak dapat diunduh");

    const gapHtml = renderToStaticMarkup(
      createElement(CashBookReportView, {
        report: {
          ...report,
          blankRow: 4,
          hasIntegrityIssue: true,
        },
      }),
    );
    expect(gapHtml).toContain("Ada baris kosong");
    expect(gapHtml).toContain("Baris 4 kosong");

    const emptyHtml = renderToStaticMarkup(
      createElement(CashBookReportView, {
        report: { ...report, transactions: [], hasTransactions: false },
      }),
    );
    expect(emptyHtml).toContain("Tidak ada transaksi pada periode ini.");

    const noBookHtml = renderToStaticMarkup(
      createElement(CashBookReportView, {
        report: buildCashBookReport({
          book: null,
          period: FEB_2026,
          rows: [],
          broken: null,
        }),
      }),
    );
    expect(noBookHtml).toContain("Belum ada buku kas");
  });

  it("Rekap Iuran has 9 columns, source labels, missing data and warnings", () => {
    const yearly = parseReportParams({ tahun: "2026" }, "2026-12-18").query.period;
    const legacy: LegacyRecapRow = {
      rowNumber: 2,
      year: 2026,
      month: 1,
      payerCount: 80,
      total: 5000000,
      kasRt: 4360000,
      dansos: 400000,
      seventeen: 240000,
    };
    const report = buildMonthlyRecapReport({
      period: yearly,
      legacyRows: [legacy],
      duesRows: [],
      rates: [RATE_2026],
      activeHouseholds: 97,
      recordingStartsOn: "2026-12-01",
    });
    const html = renderToStaticMarkup(
      createElement(RecapReportView, { report }),
    );
    for (const text of [
      "Bulan",
      "Sumber",
      "Jumlah KK Bayar",
      "Target",
      "Terkumpul",
      "Selisih",
      "Kas RT",
      "DANSOS",
      "17-an",
      "Januari 2026",
      "REKAP_LEGACY",
      "IURAN",
      "tidak ada data",
      "Tidak ada data REKAP_LEGACY",
      "Rp 5.000.000",
      "Rp 6.305.000",
      "Rekap iuran bulanan periode Tahunan - 2026",
    ]) {
      expect(html, text).toContain(text);
    }
    expect(html).toContain("sm:hidden");
    expect(html).toContain("hidden overflow-x-auto sm:block");
    expect(html).toContain("<caption");
    expect(html).not.toContain("<h3");
    expect(html).toMatch(/scope="row"/);
    expect(html).toContain("hidden sm:inline");

    const missingRate = buildMonthlyRecapReport({
      period: yearly,
      legacyRows: [legacy],
      duesRows: [],
      rates: [],
      activeHouseholds: 97,
      recordingStartsOn: "2026-12-01",
    });
    const noRateHtml = renderToStaticMarkup(
      createElement(RecapReportView, { report: missingRate }),
    );
    expect(noRateHtml).toContain("Ada periode tanpa tarif");
    expect(noRateHtml).toContain("target dan selisih dikosongkan");
  });

  it("Tunggakan has summary, list table, phone cards and an empty state", () => {
    const period = parseReportParams({ tahun: "2026" }, "2026-12-18").query.period;
    const report: ArrearsReport = {
      kind: "tunggakan",
      period,
      year: 2026,
      entries: [
        {
          household: {
            id: "kk-secret-id",
            houseNo: "4 E - 07",
            headName: "MANSYUR",
            active: true,
            joinedOn: "",
          },
          unpaid: [
            { year: 2026, month: 11, amount: 65000 },
            { year: 2026, month: 12, amount: 65000 },
          ],
          total: 130000,
          oldest: { year: 2026, month: 11 },
        },
      ],
      totalArrears: 130000,
      unpaidCount: 2,
      missingRates: [{ year: 2026, month: 12 }],
      recordingStartsOn: "2026-12-01",
      today: "2026-12-18",
    };
    const html = renderToStaticMarkup(
      createElement(ArrearsReportView, { report }),
    );
    for (const text of [
      "Total Tunggakan",
      "Jumlah KK Menunggak",
      "Jumlah Periode Belum Bayar",
      "Batas Pencatatan",
      "01/12/2026",
      "No Rumah",
      "Periode Belum Bayar",
      "Periode Tertua",
      "4 E - 07",
      "MANSYUR",
      "November 2026",
      "Rp 130.000",
      "Ada periode tanpa tarif",
      "Daftar tunggakan tahun 2026 periode Tahunan - 2026",
    ]) {
      expect(html, text).toContain(text);
    }
    expect(html).toContain("<caption");
    expect(html).toContain("sm:hidden");
    expect(html).toContain("hidden overflow-x-auto sm:block");
    expect(html).toContain(">Daftar tunggakan 2026</h3>");
    expect(html).toContain(">Total</p>");
    expect(html).toMatch(/scope="row"/);
    expect(html).not.toContain("Matriks");
    expect(html).not.toContain("kk-secret-id");

    const emptyHtml = renderToStaticMarkup(
      createElement(ArrearsReportView, {
        report: { ...report, entries: [], totalArrears: 0, unpaidCount: 0 },
      }),
    );
    expect(emptyHtml).toContain("Tidak ada tunggakan");
    expect(emptyHtml).toContain(
      "Semua KK aktif sudah lunas untuk periode yang lewat.",
    );
  });

  it("Konsolidasi shows the reference date, all books, total row and alerts", () => {
    const report = buildConsolidationReport({
      period: FEB_2026,
      books: [
        {
          book: book("Kas RT"),
          rows: [ledgerRow(2, "2026-01-01", "Saldo", 1200000, 0, 1200000)],
          broken: null,
        },
        {
          book: book("Kas DANSOS", false),
          rows: [],
          broken: null,
        },
      ],
    });
    const html = renderToStaticMarkup(
      createElement(ConsolidationReportView, { report }),
    );
    for (const text of [
      "Posisi saldo per",
      "28/02/2026",
      "Total Saldo Konsolidasi",
      "Kas RT",
      "Kas DANSOS",
      "nonaktif",
      "Rp 1.200.000",
      "Saldo tiap buku kas per 28/02/2026",
      "Buku Kas",
      "Saldo per 28/02/2026",
    ]) {
      expect(html, text).toContain(text);
    }
    expect(html).toContain("<caption");
    expect(html).toContain("sm:hidden");
    expect(html).toContain("hidden overflow-x-auto sm:block");
    expect(html).toContain(">Saldo per 28/02/2026</h3>");
    expect(html).toMatch(/scope="row"/);

    const brokenHtml = renderToStaticMarkup(
      createElement(ConsolidationReportView, {
        report: buildConsolidationReport({
          period: FEB_2026,
          books: [
            {
              book: book("Kas RT"),
              rows: [
                ledgerRow(2, "2026-01-01", "Saldo", 0, 0, 100),
                ledgerRow(4, "2026-01-02", "Loncat", 0, 0, 100),
              ],
              broken: null,
            },
          ],
        }),
      }),
    );
    expect(brokenHtml).toContain("Ada baris kosong");
    expect(brokenHtml).toContain("PDF laporan tidak dapat diunduh");

    const emptyHtml = renderToStaticMarkup(
      createElement(ConsolidationReportView, {
        report: buildConsolidationReport({ period: FEB_2026, books: [] }),
      }),
    );
    expect(emptyHtml).toContain("Belum ada buku kas");
  });
});

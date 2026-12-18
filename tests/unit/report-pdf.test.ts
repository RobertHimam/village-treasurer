import { inflateSync } from "node:zlib";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  buildCashBookReport,
  buildConsolidationReport,
  buildMonthlyRecapReport,
  parseReportParams,
  reportPdfBlockReason,
  type ArrearsReport,
  type LegacyRecapRow,
  type ReportPeriod,
} from "@/lib/domain/reports";
import { pdfSafeText, renderReportPdf } from "@/lib/reports/pdf";
import type { DuesRow, Rate } from "@/lib/domain/dues";
import type { Book, LedgerRow } from "@/lib/domain/types";

/** Extract the text pdf-lib drew from its (Flate-compressed) content streams. */
function pdfText(bytes: Uint8Array): string {
  const raw = Buffer.from(bytes).toString("latin1");
  const pieces: string[] = [];
  const streamRe = /stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = streamRe.exec(raw))) {
    const start = match.index + match[0].length;
    const end = raw.indexOf("endstream", start);
    if (end < 0) continue;
    const chunk = Buffer.from(raw.slice(start, end), "latin1");
    let content: string;
    try {
      content = inflateSync(chunk).toString("latin1");
    } catch {
      content = chunk.toString("latin1");
    }
    if (!content.includes("Tj")) continue;
    const hexRe = /<([0-9A-Fa-f]+)>\s*Tj/g;
    let hexMatch: RegExpExecArray | null;
    while ((hexMatch = hexRe.exec(content))) {
      pieces.push(Buffer.from(hexMatch[1], "hex").toString("latin1"));
    }
  }
  return pieces.join("\n");
}

/** Baseline y positions of every text run, to check page-margin safety. */
function pdfTextBaselines(bytes: Uint8Array): number[] {
  const raw = Buffer.from(bytes).toString("latin1");
  const ys: number[] = [];
  const streamRe = /stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = streamRe.exec(raw))) {
    const start = match.index + match[0].length;
    const end = raw.indexOf("endstream", start);
    if (end < 0) continue;
    const chunk = Buffer.from(raw.slice(start, end), "latin1");
    let content: string;
    try {
      content = inflateSync(chunk).toString("latin1");
    } catch {
      content = chunk.toString("latin1");
    }
    if (!content.includes("Tj")) continue;
    const posRe = /1 0 0 1 (?:-?[\d.]+) (-?[\d.]+) Tm\r?\n<[0-9A-Fa-f]+> Tj/g;
    let position: RegExpExecArray | null;
    while ((position = posRe.exec(content))) {
      ys.push(Number(position[1]));
    }
  }
  return ys;
}

function book(name: string, active = true): Book {
  return {
    id: `book-${name}`,
    name,
    tab: name.toUpperCase(),
    description: "",
    active,
  };
}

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
    id: `uuid-${rowNumber}`,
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

function duesRow(householdId: string, year: number, month: number): DuesRow {
  return {
    id: `dues-${householdId}-${month}`,
    receiptNo: "KT-202612-0001",
    householdId,
    date: "2026-12-05",
    year,
    month,
    amount: 65000,
    rateId: RATE_2026.id,
    recordedBy: "bendahara@example.com",
    rowNumber: 2,
  };
}

function legacyRow(month: number, payerCount: number, total: number): LegacyRecapRow {
  return {
    rowNumber: month + 1,
    year: 2026,
    month,
    payerCount,
    total,
    kasRt: total - 8000 * payerCount,
    dansos: 5000 * payerCount,
    seventeen: 3000 * payerCount,
  };
}

const FEB_2026: ReportPeriod = {
  mode: "bulanan",
  year: 2026,
  month: 2,
  from: "2026-02-01",
  to: "2026-02-28",
  label: "Bulanan - Februari 2026",
};

async function pageSizes(bytes: Uint8Array): Promise<Array<[number, number]>> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => [page.getWidth(), page.getHeight()]);
}

describe("report PDF documents (ADR 0028, 0035)", () => {
  it("renders a valid portrait Buku Kas PDF with letterhead, figures and signatures", async () => {
    const rows = [
      ledgerRow(2, "2026-01-31", "Saldo awal", 0, 0, 1200000),
      ledgerRow(3, "2026-02-01", "Iuran warga", 500000, 0, 1700000),
      ledgerRow(4, "2026-02-10", "Beli ATK — é 漢字", 0, 200000, 1500000),
    ];
    const report = buildCashBookReport({
      book: book("Kas RT"),
      period: FEB_2026,
      rows,
      broken: null,
    });
    const bytes = await renderReportPdf(report);
    expect(Buffer.from(bytes.subarray(0, 5)).toString("latin1")).toBe("%PDF-");

    const sizes = await pageSizes(bytes);
    expect(sizes).toHaveLength(1);
    expect(sizes[0][0]).toBeCloseTo(595.28, 0);
    expect(sizes[0][1]).toBeCloseTo(841.89, 0);

    const text = pdfText(bytes);
    for (const expected of [
      "RT 31 / RW 06",
      "Perum Surya Residence",
      "Damarsi Buduran Sidoarjo",
      "Laporan Buku Kas - Kas RT",
      "Periode: Bulanan - Februari 2026",
      "Tanggal",
      "Nama Kegiatan",
      "Pemasukan",
      "Pengeluaran",
      "Saldo",
      "Saldo Awal",
      "01/02/2026",
      "Iuran warga",
      "Beli ATK - e ??",
      "Rp 1.200.000",
      "Rp 1.700.000",
      "Rp 1.500.000",
      "Rp 500.000",
      "Rp 200.000",
      "Total Masuk",
      "Total Keluar",
      "Saldo Akhir",
      "Halaman 1 dari 1",
      "Ketua RT",
      "Bendahara",
    ]) {
      expect(text, expected).toContain(expected);
    }
    // No internal IDs, emails or UUIDs in the PDF text.
    expect(text).not.toContain("bendahara@example.com");
    expect(text).not.toContain("uuid-");
    expect(text).not.toMatch(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
    );
  });

  it("keeps the opening row and a note when the period has no transactions", async () => {
    const report = buildCashBookReport({
      book: book("Kas DANSOS"),
      period: FEB_2026,
      rows: [ledgerRow(2, "2026-01-31", "Saldo awal", 0, 0, 10568000)],
      broken: null,
    });
    const text = pdfText(await renderReportPdf(report));
    expect(text).toContain("Saldo Awal");
    expect(text).toContain("Rp 10.568.000");
    expect(text).toContain("Tidak ada transaksi pada periode ini.");
  });

  it("renders Rekap Iuran Bulanan in landscape with both sources and notes", async () => {
    const period = parseReportParams({ tahun: "2026" }, "2026-12-18").query.period;
    const report = buildMonthlyRecapReport({
      period,
      legacyRows: [legacyRow(1, 80, 5000000)],
      duesRows: [
        duesRow("kk-a", 2026, 12),
        duesRow("kk-b", 2026, 12),
        duesRow("kk-c", 2026, 12),
      ],
      rates: [RATE_2026],
      activeHouseholds: 97,
      recordingStartsOn: "2026-12-01",
    });
    const bytes = await renderReportPdf(report);
    const sizes = await pageSizes(bytes);
    expect(sizes[0][0]).toBeCloseTo(841.89, 0);
    expect(sizes[0][1]).toBeCloseTo(595.28, 0);

    const text = pdfText(bytes);
    for (const expected of [
      "Laporan Rekap Iuran Bulanan",
      "Periode: Tahunan - 2026",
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
      "Desember 2026",
      "REKAP_LEGACY",
      "IURAN",
      "tidak ada data",
      "Tidak ada data REKAP_LEGACY untuk: Februari 2026",
      "Rp 5.000.000",
      "Rp 6.305.000",
      "Rp 195.000",
      "Rp 4.360.000",
      "Ketua RT",
      "Bendahara",
    ]) {
      expect(text, expected).toContain(expected);
    }
    expect(text).toMatch(/Halaman 1 dari \d+/);
  });

  it("notes missing rates in the Rekap PDF while keeping collected figures", async () => {
    const period = parseReportParams(
      { laporan: "rekap-iuran", periode: "bulanan", tahun: "2026", bulan: "12" },
      "2026-12-18",
    ).query.period;
    const report = buildMonthlyRecapReport({
      period,
      legacyRows: [],
      duesRows: [duesRow("kk-a", 2026, 12)],
      rates: [],
      activeHouseholds: 97,
      recordingStartsOn: "2026-12-01",
    });
    const text = pdfText(await renderReportPdf(report));
    expect(text).toContain("Ada periode tanpa tarif");
    expect(text).toContain("Ada periode tanpa tarif: Desember 2026. Target dan selisih dikosongkan.");
    expect(text).toContain("Desember 2026");
    expect(text).toContain("Rp 65.000");
    expect(text).toContain("IURAN");
  });

  it("renders Tunggakan summary, list and empty-state note", async () => {
    const period = parseReportParams({ tahun: "2026" }, "2026-12-18").query.period;
    const report: ArrearsReport = {
      kind: "tunggakan",
      period,
      year: 2026,
      entries: [
        {
          household: {
            id: "kk-1",
            houseNo: "4 E - 07",
            headName: "MANSYUR",
            active: true,
            joinedOn: "",
          },
          unpaid: [
            { year: 2026, month: 12, amount: 65000 },
            { year: 2026, month: 11, amount: 65000 },
          ],
          total: 130000,
          oldest: { year: 2026, month: 11 },
        },
      ],
      totalArrears: 130000,
      unpaidCount: 2,
      missingRates: [],
      recordingStartsOn: "2026-12-01",
      today: "2026-12-18",
    };
    const text = pdfText(await renderReportPdf(report));
    for (const expected of [
      "Laporan Tunggakan",
      "Tahun laporan: 2026",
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
    ]) {
      expect(text, expected).toContain(expected);
    }
    // No matrix is rendered: no month columns inside the arrears PDF.
    expect(text).not.toContain("Matriks");

    const empty = pdfText(
      await renderReportPdf({ ...report, entries: [], totalArrears: 0, unpaidCount: 0 }),
    );
    expect(empty).toContain(
      "Semua KK aktif sudah lunas untuk periode yang lewat.",
    );
  });

  it("notes missing tariffs in the Tunggakan PDF (ADR 0032, 0036)", async () => {
    const period = parseReportParams({ tahun: "2026" }, "2026-12-18").query.period;
    const report: ArrearsReport = {
      kind: "tunggakan",
      period,
      year: 2026,
      entries: [],
      totalArrears: 0,
      unpaidCount: 0,
      missingRates: [
        { year: 2026, month: 11 },
        { year: 2026, month: 12 },
      ],
      recordingStartsOn: null,
      today: "2026-12-18",
    };
    const bytes = await renderReportPdf(report);
    expect(Buffer.from(bytes.subarray(0, 5)).toString("latin1")).toBe("%PDF-");
    const text = pdfText(bytes);
    for (const expected of [
      "Laporan Tunggakan",
      "Ada periode tanpa tarif: November 2026, Desember 2026.",
      "Semua KK aktif sudah lunas untuk periode yang lewat.",
      "Halaman 1 dari 1",
      "Ketua RT",
      "Bendahara",
    ]) {
      expect(text, expected).toContain(expected);
    }
  });

  it("clamps an extremely long table cell so a row never overflows the page", async () => {
    const longDescription = `Kegiatan ${"A".repeat(5000)} selesai`;
    const report = buildCashBookReport({
      book: book("Kas RT"),
      period: FEB_2026,
      rows: [
        ledgerRow(2, "2026-02-01", "Iuran warga", 500000, 0, 500000),
        ledgerRow(3, "2026-02-02", longDescription, 0, 100000, 400000),
        ledgerRow(4, "2026-02-03", "Beli ATK", 0, 50000, 350000),
      ],
      broken: null,
    });
    const bytes = await renderReportPdf(report);
    expect(Buffer.from(bytes.subarray(0, 5)).toString("latin1")).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    const pageCount = doc.getPageCount();
    expect(pageCount).toBeGreaterThan(1);

    const text = pdfText(bytes);
    for (let page = 1; page <= pageCount; page += 1) {
      expect(text).toContain(`Halaman ${page} dari ${pageCount}`);
    }
    // The oversized cell is cut with an ellipsis instead of flowing off-page.
    expect(text).toContain("...");
    // No text may cross the bottom content margin or collide with the page
    // number, which sits at y = 26.
    const baselines = pdfTextBaselines(bytes);
    expect(baselines.length).toBeGreaterThan(0);
    for (const y of baselines) {
      expect(y === 26 || y >= 58, `text baseline y=${y}`).toBe(true);
    }
    // Rows after the clamped row still render, and the signature stays whole.
    expect(text).toContain("Beli ATK");
    expect(text).toContain("Ketua RT");
    expect(text).toContain("Bendahara");
  });

  it("renders Konsolidasi with the reference date and total row", async () => {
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
    const text = pdfText(await renderReportPdf(report));
    for (const expected of [
      "Laporan Konsolidasi",
      "Saldo per 28/02/2026",
      "Periode Laporan: Bulanan - Februari 2026",
      "Buku Kas",
      "Saldo per 28/02/2026",
      "Kas RT",
      "Kas DANSOS (nonaktif)",
      "Rp 1.200.000",
      "Total Saldo Konsolidasi",
      "Rp 0",
    ]) {
      expect(text, expected).toContain(expected);
    }
  });

  it("repeats the letterhead and table header, numbers every page and signs the last page", async () => {
    const rows: LedgerRow[] = [];
    let balance = 0;
    for (let index = 0; index < 75; index += 1) {
      balance += 10000;
      rows.push(
        ledgerRow(
          index + 2,
          "2026-02-01",
          `Transaksi ${index + 1}`,
          10000,
          0,
          balance,
        ),
      );
    }
    const report = buildCashBookReport({
      book: book("Kas RT"),
      period: FEB_2026,
      rows,
      broken: null,
    });
    const bytes = await renderReportPdf(report);
    const sizes = await pageSizes(bytes);
    expect(sizes.length).toBeGreaterThan(1);

    const text = pdfText(bytes);
    const headerCount = (text.match(/RT 31 \/ RW 06/g) ?? []).length;
    expect(headerCount).toBe(sizes.length);
    const tableHeaderCount = (text.match(/Nama Kegiatan/g) ?? []).length;
    expect(tableHeaderCount).toBe(sizes.length);
    for (let page = 1; page <= sizes.length; page += 1) {
      expect(text).toContain(`Halaman ${page} dari ${sizes.length}`);
    }
    // Signature block appears once, after the last page's table rows.
    expect((text.match(/Ketua RT/g) ?? []).length).toBe(1);
    expect((text.match(/Bendahara/g) ?? []).length).toBe(1);
    expect(text.indexOf("Ketua RT")).toBeGreaterThan(
      text.indexOf(`Halaman ${sizes.length} dari ${sizes.length}`) > -1
        ? text.lastIndexOf("Transaksi 75")
        : text.lastIndexOf("Transaksi 75"),
    );
  });

  it("refuses blocked report data through the shared policy helper", () => {
    const broken = buildCashBookReport({
      book: book("Kas RT"),
      period: FEB_2026,
      rows: [ledgerRow(2, "2026-01-01", "Saldo", 0, 0, 100)],
      broken: { rowNumber: 2, expected: 200, actual: 100 },
    });
    expect(reportPdfBlockReason(broken)?.code).toBe("ledger_broken");

    const consolidation = buildConsolidationReport({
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
    });
    expect(reportPdfBlockReason(consolidation)?.code).toBe("ledger_blank_row");
  });
});

describe("pdfSafeText", () => {
  it("normalizes typography and replaces characters standard fonts cannot encode", () => {
    expect(pdfSafeText("Iuran — “warga” … café")).toBe('Iuran - "warga" ... cafe');
    expect(pdfSafeText("漢字 😀")).toBe("?? ??");
    expect(pdfSafeText("baris\nbaru\tkolom")).toBe("baris baru kolom");
  });
});

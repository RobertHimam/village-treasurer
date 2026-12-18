/**
 * Server-side PDF rendering for the four reports (ADR 0028, 0035, 0036).
 * Uses pdf-lib with the built-in Helvetica fonts: pure JavaScript, no browser,
 * no native dependency, no external PDF service.
 */
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { formatDateID } from "@/lib/domain/date";
import { periodLabel } from "@/lib/domain/dues";
import { formatRupiah } from "@/lib/domain/money";
import type {
  ArrearsReport,
  CashBookReport,
  ConsolidationReport,
  MonthlyRecapReport,
  ReportData,
} from "@/lib/domain/reports";

const PORTRAIT: [number, number] = [595.28, 841.89];
const LANDSCAPE: [number, number] = [841.89, 595.28];

const MARGIN_X = 40;
const HEADER_TOP = 36;
const CONTENT_BOTTOM = 58;

const INK = rgb(15 / 255, 23 / 255, 42 / 255);
const MUTED = rgb(0.38, 0.42, 0.5);
const BORDER = rgb(0.78, 0.8, 0.84);
const HEADER_FILL = rgb(0.94, 0.95, 0.97);
const HEADER_RULE = rgb(30 / 255, 58 / 255, 138 / 255);

interface Column {
  header: string;
  width: number;
  align?: "left" | "right" | "center";
}

interface ReportMeta {
  title: string;
  subtitle: string[];
  landscape: boolean;
}

/**
 * Standard PDF fonts only encode WinAnsi; replace anything outside safe ASCII
 * so user-entered descriptions or names can never crash PDF generation.
 */
export function pdfSafeText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\u00B7/g, "-")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E]/g, "?");
}

export function wrapPdfText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const safe = pdfSafeText(text).trim();
  if (!safe) return [""];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      current = "";
    }
    if (font.widthOfTextAtSize(word, size) <= maxWidth) {
      current = word;
      continue;
    }
    let chunk = "";
    for (const char of word) {
      const next = chunk + char;
      if (font.widthOfTextAtSize(next, size) > maxWidth && chunk) {
        lines.push(chunk);
        chunk = char;
      } else {
        chunk = next;
      }
    }
    current = chunk;
  }
  if (current || lines.length === 0) lines.push(current);
  return lines;
}

class ReportBuilder {
  private pages: PDFPage[] = [];
  private page!: PDFPage;
  private cursorTop = 0;
  private pageContentTop = 0;
  private contentWidth = 0;
  private pageHeight = 0;

  constructor(
    private readonly doc: PDFDocument,
    private readonly regular: PDFFont,
    private readonly bold: PDFFont,
    private readonly meta: ReportMeta,
  ) {}

  private get pageWidth(): number {
    return this.meta.landscape ? LANDSCAPE[0] : PORTRAIT[0];
  }

  private addPage(): void {
    const size = this.meta.landscape ? LANDSCAPE : PORTRAIT;
    this.page = this.doc.addPage(size);
    this.pages.push(this.page);
    this.pageHeight = size[1];
    this.contentWidth = size[0] - MARGIN_X * 2;

    const centerX = size[0] / 2;
    let y = this.pageHeight - HEADER_TOP - 12;
    const drawCentered = (
      text: string,
      font: PDFFont,
      fontSize: number,
      color = INK,
    ) => {
      const safe = pdfSafeText(text);
      const width = font.widthOfTextAtSize(safe, fontSize);
      this.page.drawText(safe, {
        x: centerX - width / 2,
        y,
        size: fontSize,
        font,
        color,
      });
    };

    drawCentered("RT 31 / RW 06", this.bold, 14);
    y -= 17;
    drawCentered("Perum Surya Residence", this.regular, 9.5);
    y -= 13;
    drawCentered("Damarsi Buduran Sidoarjo", this.regular, 9.5);

    y -= 12;
    this.page.drawLine({
      start: { x: MARGIN_X, y },
      end: { x: size[0] - MARGIN_X, y },
      thickness: 1.2,
      color: HEADER_RULE,
    });

    y -= 22;
    const title = pdfSafeText(this.meta.title);
    this.page.drawText(title, {
      x: MARGIN_X,
      y,
      size: 12,
      font: this.bold,
      color: INK,
    });
    y -= 15;
    for (const line of this.meta.subtitle) {
      this.page.drawText(pdfSafeText(line), {
        x: MARGIN_X,
        y,
        size: 9,
        font: this.regular,
        color: MUTED,
      });
      y -= 12;
    }
    y -= 4;
    this.page.drawLine({
      start: { x: MARGIN_X, y },
      end: { x: size[0] - MARGIN_X, y },
      thickness: 0.5,
      color: BORDER,
    });
    this.cursorTop = y - 12;
    this.pageContentTop = this.cursorTop;
  }

  start(): void {
    this.addPage();
  }

  private newPage(): void {
    this.addPage();
  }

  private ensureSpace(height: number): void {
    if (this.cursorTop - height < CONTENT_BOTTOM) this.newPage();
  }

  drawSectionHeading(text: string): void {
    this.ensureSpace(18);
    this.page.drawText(pdfSafeText(text), {
      x: MARGIN_X,
      y: this.cursorTop - 9,
      size: 9.5,
      font: this.bold,
      color: INK,
    });
    this.cursorTop -= 16;
  }

  drawParagraph(text: string, fontSize = 8.5, indent = 0): void {
    const lineHeight = fontSize * 1.35;
    const width = this.contentWidth - indent;
    const lines = wrapPdfText(text, this.regular, fontSize, width);
    for (const line of lines) {
      this.ensureSpace(lineHeight + 2);
      this.page.drawText(pdfSafeText(line), {
        x: MARGIN_X + indent,
        y: this.cursorTop - fontSize,
        size: fontSize,
        font: this.regular,
        color: INK,
      });
      this.cursorTop -= lineHeight;
    }
  }

  drawSummary(items: ReadonlyArray<{ label: string; value: string }>): void {
    const cols = 2;
    const rows = Math.ceil(items.length / cols);
    const rowHeight = 19;
    const boxHeight = rows * rowHeight;
    this.ensureSpace(boxHeight + 10);
    const cellWidth = this.contentWidth / cols;
    const top = this.cursorTop;
    this.page.drawRectangle({
      x: MARGIN_X,
      y: top - boxHeight,
      width: this.contentWidth,
      height: boxHeight,
      borderColor: BORDER,
      borderWidth: 0.6,
      color: rgb(1, 1, 1),
    });
    for (let index = 0; index < items.length; index += 1) {
      const row = Math.floor(index / cols);
      const col = index % cols;
      const cellX = MARGIN_X + col * cellWidth;
      if (col > 0) {
        this.page.drawLine({
          start: { x: cellX, y: top },
          end: { x: cellX, y: top - boxHeight },
          thickness: 0.4,
          color: BORDER,
        });
      }
      if (row > 0) {
        this.page.drawLine({
          start: { x: cellX, y: top - row * rowHeight },
          end: { x: cellX + cellWidth, y: top - row * rowHeight },
          thickness: 0.4,
          color: BORDER,
        });
      }
      const item = items[index];
      const label = pdfSafeText(item.label);
      const value = pdfSafeText(item.value);
      const baseline = top - row * rowHeight - 12.5;
      this.page.drawText(label, {
        x: cellX + 6,
        y: baseline,
        size: 7.5,
        font: this.regular,
        color: MUTED,
      });
      const valueWidth = this.bold.widthOfTextAtSize(value, 8.5);
      this.page.drawText(value, {
        x: cellX + cellWidth - 6 - valueWidth,
        y: baseline,
        size: 8.5,
        font: this.bold,
        color: INK,
      });
    }
    this.cursorTop -= boxHeight + 12;
  }

  drawTable(
    columns: readonly Column[],
    rows: ReadonlyArray<ReadonlyArray<string>>,
    options: {
      fontSize?: number;
      footer?: ReadonlyArray<string>;
      footerLabel?: string;
    } = {},
  ): void {
    const fontSize = options.fontSize ?? 8;
    const headerSize = Math.min(fontSize, 7.5);
    const headerLineHeight = headerSize * 1.2;
    const padX = 3;
    const padY = 3.5;

    const columnStart: number[] = [];
    let x = MARGIN_X;
    for (const column of columns) {
      columnStart.push(x);
      x += column.width;
    }

    const clampLines = (
      lines: string[],
      maxLines: number,
      font: PDFFont,
      size: number,
      maxWidth: number,
    ): string[] => {
      if (lines.length <= maxLines) return lines;
      const kept = lines.slice(0, maxLines);
      let last = kept[kept.length - 1] ?? "";
      const suffix = "...";
      while (
        last.length > 0 &&
        font.widthOfTextAtSize(last + suffix, size) > maxWidth
      ) {
        last = last.slice(0, -1);
      }
      kept[kept.length - 1] = `${last}${suffix}`;
      return kept;
    };

    let maxRowLines = 1;

    const cellLines = (
      cell: string,
      font: PDFFont,
      size: number,
      columnIndex: number,
    ): string[] => {
      const maxWidth = columns[columnIndex].width - padX * 2;
      return clampLines(
        wrapPdfText(cell, font, size, maxWidth),
        maxRowLines,
        font,
        size,
        maxWidth,
      );
    };

    const drawRow = (
      cells: ReadonlyArray<string>,
      font: PDFFont,
      size: number,
      height: number,
      alignments: ReadonlyArray<Column["align"]>,
    ) => {
      let lineTop = this.cursorTop;
      const wrapped = cells.map((cell, index) =>
        cellLines(cell, font, size, index),
      );
      const maxLines = Math.max(1, ...wrapped.map((lines) => lines.length));
      // Vertically center the block inside the row.
      const blockHeight = maxLines * size * 1.25;
      const firstBaseline = lineTop - (height - blockHeight) / 2 - size * 0.95;
      for (let col = 0; col < columns.length; col += 1) {
        const lines = wrapped[col];
        const alignment = alignments[col] ?? columns[col].align ?? "left";
        for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
          const text = lines[lineIndex];
          if (!text) continue;
          const textWidth = font.widthOfTextAtSize(text, size);
          let textX = columnStart[col] + padX;
          if (alignment === "right") {
            textX = columnStart[col] + columns[col].width - padX - textWidth;
          } else if (alignment === "center") {
            textX =
              columnStart[col] + (columns[col].width - textWidth) / 2;
          }
          this.page.drawText(text, {
            x: textX,
            y: firstBaseline - lineIndex * size * 1.25,
            size,
            font,
            color: INK,
          });
        }
      }
      lineTop -= height;
      this.cursorTop = lineTop;
      this.page.drawLine({
        start: { x: MARGIN_X, y: lineTop },
        end: { x: MARGIN_X + this.contentWidth, y: lineTop },
        thickness: 0.4,
        color: BORDER,
      });
    };

    const headerHeightFor = () => {
      const wrapped = columns.map((column) =>
        wrapPdfText(column.header, this.bold, headerSize, column.width - padX * 2),
      );
      const maxLines = Math.max(1, ...wrapped.map((lines) => lines.length));
      return maxLines * headerLineHeight + padY * 2;
    };

    const drawHeader = () => {
      const headerHeight = headerHeightFor();
      const top = this.cursorTop;
      this.page.drawRectangle({
        x: MARGIN_X,
        y: top - headerHeight,
        width: this.contentWidth,
        height: headerHeight,
        color: HEADER_FILL,
      });
      const wrapped = columns.map((column) =>
        wrapPdfText(column.header, this.bold, headerSize, column.width - padX * 2),
      );
      for (let col = 0; col < columns.length; col += 1) {
        const lines = wrapped[col];
        const alignment = columns[col].align ?? "left";
        for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
          const text = lines[lineIndex];
          if (!text) continue;
          const textWidth = this.bold.widthOfTextAtSize(text, headerSize);
          let textX = columnStart[col] + padX;
          if (alignment === "right") {
            textX = columnStart[col] + columns[col].width - padX - textWidth;
          } else if (alignment === "center") {
            textX = columnStart[col] + (columns[col].width - textWidth) / 2;
          }
          this.page.drawText(text, {
            x: textX,
            y: top - padY - headerSize - 0.5 - lineIndex * headerLineHeight,
            size: headerSize,
            font: this.bold,
            color: INK,
          });
        }
      }
      this.page.drawLine({
        start: { x: MARGIN_X, y: top - headerHeight },
        end: { x: MARGIN_X + this.contentWidth, y: top - headerHeight },
        thickness: 0.7,
        color: MUTED,
      });
      this.page.drawLine({
        start: { x: MARGIN_X, y: top },
        end: { x: MARGIN_X + this.contentWidth, y: top },
        thickness: 0.7,
        color: MUTED,
      });
      this.cursorTop = top - headerHeight;
    };

    this.ensureSpace(headerHeightFor() + 18);
    drawHeader();

    const alignments = columns.map((column) => column.align ?? "left");

    // A single row must always fit between the repeated table header and the
    // page footer. Extreme cell text is clamped with an ellipsis so a row can
    // never overflow the bottom margin or overlap the page number.
    const availableRowHeight = Math.max(
      fontSize * 1.25 + padY * 2,
      this.pageContentTop - CONTENT_BOTTOM - headerHeightFor() - 4,
    );
    maxRowLines = Math.max(
      1,
      Math.floor((availableRowHeight - padY * 2) / (fontSize * 1.25)),
    );

    const rowHeightFor = (cells: ReadonlyArray<string>, font: PDFFont, size: number) => {
      let maxLines = 1;
      for (let col = 0; col < columns.length; col += 1) {
        const lines = cellLines(cells[col] ?? "", font, size, col);
        maxLines = Math.max(maxLines, lines.length);
      }
      return Math.max(15, maxLines * size * 1.25 + padY * 2);
    };

    const drawBodyRow = (
      cells: ReadonlyArray<string>,
      options: { bold?: boolean; footer?: boolean } = {},
    ) => {
      const font = options.bold ? this.bold : this.regular;
      const height = rowHeightFor(cells, font, fontSize);
      if (this.cursorTop - height < CONTENT_BOTTOM) {
        this.newPage();
        drawHeader();
      }
      if (options.footer) {
        // Extra rule above the total row.
        const top = this.cursorTop;
        this.page.drawLine({
          start: { x: MARGIN_X, y: top },
          end: { x: MARGIN_X + this.contentWidth, y: top },
          thickness: 0.8,
          color: MUTED,
        });
      }
      drawRow(cells, font, fontSize, height, alignments);
    };

    for (const row of rows) {
      drawBodyRow(
        columns.map((_, index) => row[index] ?? ""),
      );
    }
    if (options.footer) {
      drawBodyRow(
        columns.map((_, index) => options.footer?.[index] ?? ""),
        { bold: true, footer: true },
      );
    }
    this.cursorTop -= 10;
  }

  drawNotes(notes: ReadonlyArray<string>): void {
    if (notes.length === 0) return;
    this.drawSectionHeading("Catatan");
    for (const note of notes) {
      const lines = wrapPdfText(`- ${note}`, this.regular, 8, this.contentWidth);
      for (let index = 0; index < lines.length; index += 1) {
        this.ensureSpace(12);
        this.page.drawText(lines[index], {
          x: MARGIN_X,
          y: this.cursorTop - 8,
          size: 8,
          font: this.regular,
          color: INK,
        });
        this.cursorTop -= 11;
      }
    }
    this.cursorTop -= 6;
  }

  drawSignature(): void {
    const blockHeight = 88;
    this.ensureSpace(blockHeight + 10);
    const top = this.cursorTop;
    const half = this.contentWidth / 2;
    const lineWidth = 140;
    const labels = [
      { text: "Ketua RT", centerX: MARGIN_X + half / 2 },
      { text: "Bendahara", centerX: MARGIN_X + half + half / 2 },
    ];
    for (const item of labels) {
      const label = pdfSafeText(item.text);
      const width = this.bold.widthOfTextAtSize(label, 9.5);
      this.page.drawText(label, {
        x: item.centerX - width / 2,
        y: top - 12,
        size: 9.5,
        font: this.bold,
        color: INK,
      });
      // Empty space for the handwritten signature, then the signature line.
      this.page.drawLine({
        start: { x: item.centerX - lineWidth / 2, y: top - 68 },
        end: { x: item.centerX + lineWidth / 2, y: top - 68 },
        thickness: 0.6,
        color: INK,
      });
    }
    this.cursorTop = top - blockHeight;
  }

  finish(): void {
    const total = this.pages.length;
    this.pages.forEach((page, index) => {
      const text = pdfSafeText(`Halaman ${index + 1} dari ${total}`);
      const width = this.regular.widthOfTextAtSize(text, 8);
      page.drawText(text, {
        x: (this.pageWidth - width) / 2,
        y: 26,
        size: 8,
        font: this.regular,
        color: MUTED,
      });
    });
  }

  async save(title: string): Promise<Uint8Array> {
    this.finish();
    this.doc.setTitle(pdfSafeText(title));
    this.doc.setProducer("Kas RT 31");
    this.doc.setCreator("Kas RT 31");
    return this.doc.save({ useObjectStreams: false });
  }
}

function reportMeta(report: ReportData): ReportMeta {
  if (report.kind === "buku-kas") {
    return {
      title: report.book
        ? `Laporan Buku Kas - ${report.book.name}${report.book.active ? "" : " (nonaktif)"}`
        : "Laporan Buku Kas",
      subtitle: [`Periode: ${report.period.label}`],
      landscape: false,
    };
  }
  if (report.kind === "rekap-iuran") {
    return {
      title: "Laporan Rekap Iuran Bulanan",
      subtitle: [`Periode: ${report.period.label}`],
      landscape: true,
    };
  }
  if (report.kind === "tunggakan") {
    return {
      title: "Laporan Tunggakan",
      subtitle: [
        `Tahun laporan: ${report.year}`,
        `Periode Laporan: ${report.period.label}`,
      ],
      landscape: false,
    };
  }
  return {
    title: "Laporan Konsolidasi",
    subtitle: [
      `Saldo per ${formatDateID(report.asOf)}`,
      `Periode Laporan: ${report.period.label}`,
    ],
    landscape: false,
  };
}

function cashBookNotes(report: CashBookReport): string[] {
  const notes: string[] = [];
  if (!report.hasTransactions) {
    notes.push("Tidak ada transaksi pada periode ini.");
  }
  return notes;
}

const CASH_BOOK_COLUMNS: readonly Column[] = [
  { header: "Tanggal", width: 62 },
  { header: "Nama Kegiatan", width: 243.28 },
  { header: "Pemasukan", width: 70, align: "right" },
  { header: "Pengeluaran", width: 70, align: "right" },
  { header: "Saldo", width: 70, align: "right" },
];

function renderCashBook(builder: ReportBuilder, report: CashBookReport): void {
  builder.drawSummary([
    { label: "Saldo Awal", value: formatRupiah(report.openingBalance) },
    { label: "Total Masuk", value: formatRupiah(report.totalIn) },
    { label: "Total Keluar", value: formatRupiah(report.totalOut) },
    { label: "Saldo Akhir", value: formatRupiah(report.closingBalance) },
  ]);
  builder.drawSectionHeading("Rincian Buku Kas");
  const rows: string[][] = [
    [
      formatDateID(report.period.from),
      "Saldo Awal",
      "",
      "",
      formatRupiah(report.openingBalance),
    ],
    ...report.transactions.map((row) => [
      row.date ? formatDateID(row.date) : "",
      row.description,
      row.amountIn !== 0 ? formatRupiah(row.amountIn) : "",
      row.amountOut !== 0 ? formatRupiah(row.amountOut) : "",
      formatRupiah(row.balance),
    ]),
  ];
  builder.drawTable(CASH_BOOK_COLUMNS, rows, { fontSize: 8 });
  builder.drawNotes(cashBookNotes(report));
}

const RECAP_COLUMNS: readonly Column[] = [
  { header: "Bulan", width: 92 },
  { header: "Sumber", width: 90 },
  { header: "Jumlah KK Bayar", width: 76, align: "right" },
  { header: "Target", width: 86, align: "right" },
  { header: "Terkumpul", width: 86, align: "right" },
  { header: "Selisih", width: 86, align: "right" },
  { header: "Kas RT", width: 82, align: "right" },
  { header: "DANSOS", width: 82, align: "right" },
  { header: "17-an", width: 81.89, align: "right" },
];

function renderRecap(builder: ReportBuilder, report: MonthlyRecapReport): void {
  const NO_DATA = "tidak ada data";
  const EMPTY = "-";
  const rows: string[][] = report.rows.map((row) => {
    const valueOrNoData = (value: number | null, format = true) =>
      row.missingData
        ? NO_DATA
        : value === null
          ? EMPTY
          : format
            ? formatRupiah(value)
            : String(value);
    return [
      periodLabel(row.year, row.month),
      row.source,
      valueOrNoData(row.payerCount, false),
      valueOrNoData(row.target),
      valueOrNoData(row.collected),
      valueOrNoData(row.variance),
      valueOrNoData(row.kasRt),
      valueOrNoData(row.dansos),
      valueOrNoData(row.seventeen),
    ];
  });
  builder.drawSectionHeading("Rekap per Bulan");
  builder.drawTable(RECAP_COLUMNS, rows, { fontSize: 7.5 });
  const notes: string[] = [];
  if (report.missingLegacyPeriods.length > 0) {
    notes.push(
      `Tidak ada data REKAP_LEGACY untuk: ${report.missingLegacyPeriods
        .map((period) => periodLabel(period.year, period.month))
        .join(", ")}.`,
    );
  }
  if (report.missingRatePeriods.length > 0) {
    notes.push(
      `Ada periode tanpa tarif: ${report.missingRatePeriods
        .map((period) => periodLabel(period.year, period.month))
        .join(", ")}. Target dan selisih dikosongkan.`,
    );
  }
  builder.drawNotes(notes);
}

const ARREARS_COLUMNS: readonly Column[] = [
  { header: "No Rumah", width: 75 },
  { header: "KK", width: 155 },
  { header: "Periode Belum Bayar", width: 90, align: "right" },
  { header: "Periode Tertua", width: 105 },
  { header: "Total", width: 90.28, align: "right" },
];

function renderArrears(builder: ReportBuilder, report: ArrearsReport): void {
  builder.drawSummary([
    { label: "Total Tunggakan", value: formatRupiah(report.totalArrears) },
    { label: "Jumlah KK Menunggak", value: String(report.entries.length) },
    { label: "Jumlah Periode Belum Bayar", value: String(report.unpaidCount) },
    {
      label: "Batas Pencatatan",
      value: report.recordingStartsOn
        ? formatDateID(report.recordingStartsOn)
        : "-",
    },
  ]);
  builder.drawSectionHeading("Daftar Tunggakan");
  if (report.entries.length > 0) {
    const rows: string[][] = report.entries.map((entry) => [
      entry.household.houseNo,
      entry.household.headName,
      String(entry.unpaid.length),
      entry.oldest
        ? periodLabel(entry.oldest.year, entry.oldest.month)
        : "-",
      formatRupiah(entry.total),
    ]);
    builder.drawTable(ARREARS_COLUMNS, rows, { fontSize: 8 });
  }
  const notes: string[] = [];
  if (report.entries.length === 0) {
    notes.push("Semua KK aktif sudah lunas untuk periode yang lewat.");
  }
  if (report.missingRates.length > 0) {
    notes.push(
      `Ada periode tanpa tarif: ${report.missingRates
        .map((period) => periodLabel(period.year, period.month))
        .join(", ")}.`,
    );
  }
  notes.push(
    "Hanya periode yang sudah lewat yang dihitung; periode berjalan baru dihitung setelah bulannya selesai.",
  );
  builder.drawNotes(notes);
}

const CONSOLIDATION_COLUMNS: readonly Column[] = [
  { header: "Buku Kas", width: 315.28 },
  { header: "Saldo", width: 200, align: "right" },
];

function renderConsolidation(
  builder: ReportBuilder,
  report: ConsolidationReport,
): void {
  const columns: Column[] = [
    { header: "Buku Kas", width: CONSOLIDATION_COLUMNS[0].width },
    {
      header: `Saldo per ${formatDateID(report.asOf)}`,
      width: CONSOLIDATION_COLUMNS[1].width,
      align: "right",
    },
  ];
  const rows: string[][] = report.rows.map((row) => [
    `${row.book.name}${row.book.active ? "" : " (nonaktif)"}`,
    formatRupiah(row.balance),
  ]);
  builder.drawSectionHeading(`Posisi Saldo per ${formatDateID(report.asOf)}`);
  builder.drawTable(columns, rows, {
    fontSize: 8.5,
    footer: ["Total Saldo Konsolidasi", formatRupiah(report.total)],
  });
  const notes: string[] = [];
  if (report.rows.length === 0) {
    notes.push("Belum ada buku kas.");
  }
  notes.push(
    `Saldo dihitung dari baris ledger terakhir sampai dengan tanggal acuan ${formatDateID(report.asOf)}.`,
  );
  builder.drawNotes(notes);
}

/** Render any report to PDF bytes. Throws if the report cannot be laid out. */
export async function renderReportPdf(report: ReportData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const meta = reportMeta(report);
  const builder = new ReportBuilder(doc, regular, bold, meta);
  builder.start();
  if (report.kind === "buku-kas") renderCashBook(builder, report);
  else if (report.kind === "rekap-iuran") renderRecap(builder, report);
  else if (report.kind === "tunggakan") renderArrears(builder, report);
  else renderConsolidation(builder, report);
  builder.drawSignature();
  return builder.save(meta.title);
}

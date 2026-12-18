/**
 * In-memory Sheets for the local demo. Server-only.
 *
 * It implements the same `SheetsApi` interface the real Google client uses, so
 * the whole write protocol (lock -> fresh read -> validate -> append -> verify
 * -> AUDIT -> release) runs unchanged. The data lives in `globalThis`, so it is
 * shared by every request in the process and disappears on a server restart.
 */
import "server-only";
import type {
  AppendResult,
  ReadOptions,
  SheetsApi,
  SpreadsheetMeta,
  WriteOptions,
} from "@/lib/sheets/api";
import { SheetCache } from "@/lib/sheets/cache";
import { createMemoryLock, type WriteLock } from "@/lib/sheets/lock";
import {
  createAuditRepository,
  createBookRepository,
  createDuesRepository,
  createHouseholdRepository,
  createLedgerRepository,
  createLegacyRecapRepository,
  createRateRepository,
  createSettingsRepository,
} from "@/lib/sheets/repositories";
import type { SheetServiceDeps } from "@/lib/sheets/service";
import { LEDGER_HEADERS, SUPPORTING_TABS } from "@/lib/sheets/tabs";

type Cell = string | number;

interface DemoSheet {
  sheetId: number;
  rows: Cell[][];
}

interface DemoStore {
  sheets: Map<string, DemoSheet>;
  cache: SheetCache;
  lock: WriteLock;
}

interface ParsedRange {
  tab: string;
  startRow: number;
  startCol: number;
  endRow: number | null;
  endCol: number;
}

const RANGE = /^(.+)!([A-Z]+)(\d+)(?::([A-Z]+)(\d*))?$/;

export const DEMO_BOOK_IDS = {
  rt: "b0000000-0000-4000-8000-000000000001",
  dansos: "b0000000-0000-4000-8000-000000000002",
  seventeen: "b0000000-0000-4000-8000-000000000003",
} as const;

const PENDING_OUT_ID = "a0000000-0000-4000-8000-000000000006";
const PENDING_IN_ID = "a0000000-0000-4000-8000-000000000014";
const PENDING_GROUP_ID = "e0000000-0000-4000-8000-000000000001";

/** 2026 rate: 65.000 = 57.000 (Kas RT) + 5.000 (DANSOS) + 3.000 (17-an). */
export const DEMO_RATE_2026_ID = "f0000000-0000-4000-8000-000000000001";

/** One sample receipt: KK 01 pays Jan–Jun 2026 on 5 July 2026. */
const SAMPLE_RECEIPT = "KT-202607-0001";
const SAMPLE_PAID_MONTHS = [1, 2, 3, 4, 5, 6];

function columnIndex(letters: string): number {
  return (
    letters
      .split("")
      .reduce((acc, char) => acc * 26 + (char.charCodeAt(0) - 64), 0) - 1
  );
}

function normalizeTab(raw: string): string {
  return raw.replace(/^'(.*)'$/, "$1").replace(/''/g, "'");
}

function parseRange(range: string): ParsedRange {
  const match = RANGE.exec(range);
  if (!match) throw new Error(`DemoSpreadsheet: range tidak valid "${range}"`);
  const [, rawTab, startColLetters, startRowText, endColLetters, endRowText] =
    match;
  return {
    tab: normalizeTab(rawTab),
    startRow: Number(startRowText),
    startCol: columnIndex(startColLetters),
    endRow: endRowText ? Number(endRowText) : null,
    endCol: endColLetters
      ? columnIndex(endColLetters)
      : columnIndex(startColLetters),
  };
}

function asNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return 0;
  const cleaned = value.replace(/\s/g, "").replace(/\./g, "").replace(/,/g, ".");
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeCell(value: unknown): Cell {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "string") return value;
  return String(value);
}

function ensureRow(sheet: DemoSheet, rowNumber: number): Cell[] {
  while (sheet.rows.length < rowNumber) sheet.rows.push([]);
  return sheet.rows[rowNumber - 1];
}

function readCell(
  sheet: DemoSheet,
  rowNumber: number,
  col: number,
  render: ReadOptions["valueRenderOption"] = "UNFORMATTED_VALUE",
  depth = 0,
): unknown {
  const raw = sheet.rows[rowNumber - 1]?.[col] ?? "";
  if (render === "FORMULA") return raw;
  // Only the Saldo column (E) carries formulas. A formula this tiny evaluator
  // does not understand is returned as text, the way Sheets shows a broken cell.
  if (col === 4 && typeof raw === "string" && raw.startsWith("=")) {
    try {
      return evaluateBalance(sheet, raw, depth + 1);
    } catch {
      return raw;
    }
  }
  return raw;
}

/** Evaluate the app's own `=0+C2-D2` / `=E2+C3-D3` balance formulas. */
function evaluateBalance(
  sheet: DemoSheet,
  formula: string,
  depth: number,
): number {
  if (depth > 20) throw new Error("DemoSpreadsheet: formula terlalu dalam");
  const compact = formula.replace(/\s/g, "");
  const match = /^=(?:E(\d+)|0)\+C(\d+)-D(\d+)$/.exec(compact);
  if (!match) throw new Error(`DemoSpreadsheet: formula tidak dikenal ${formula}`);
  const previous = match[1]
    ? asNumber(readCell(sheet, Number(match[1]), 4, "UNFORMATTED_VALUE", depth))
    : 0;
  const amountIn = asNumber(
    readCell(sheet, Number(match[2]), 2, "UNFORMATTED_VALUE", depth),
  );
  const amountOut = asNumber(
    readCell(sheet, Number(match[3]), 3, "UNFORMATTED_VALUE", depth),
  );
  return previous + amountIn - amountOut;
}

function seedSheets(): Map<string, DemoSheet> {
  const sheets = new Map<string, DemoSheet>();
  const add = (title: string, sheetId: number, rows: Cell[][]) => {
    sheets.set(title, { sheetId, rows: rows.map((row) => [...row]) });
  };

  const ledgerHeader: Cell[] = [...LEDGER_HEADERS];

  /**
   * The ledger half of the sample receipt: one income row per paid period,
   * so the demo balances stay consistent with the IURAN rows below.
   */
  const sampleLedgerRows = (
    idBase: number,
    amount: number,
    startBalance: number,
  ): Cell[][] =>
    SAMPLE_PAID_MONTHS.map((month, index) => [
      "2026-07-05",
      `Iuran ${String(month).padStart(2, "0")}/2026 - 01 Budi Santoso (${SAMPLE_RECEIPT})`,
      amount,
      0,
      startBalance + amount * (index + 1),
      `a0000000-0000-4000-8000-${String(idBase + index).padStart(12, "0")}`,
    ]);

  add("KAS RT", 10, [
    ledgerHeader,
    ["2026-01-01", "Pindahan Bulan Desember 2025", 7246800, 0, 7246800, ""],
    ["2026-01-05", "Kas bulan Januari", 5187000, 0, 12433800, ""],
    [
      "2026-01-10",
      "Perbaikan lampu gang",
      0,
      350000,
      12083800,
      "a0000000-0000-4000-8000-000000000004",
    ],
    [
      "2026-01-15",
      "Konsumsi rapat RT",
      0,
      275000,
      11808800,
      "a0000000-0000-4000-8000-000000000005",
    ],
    [
      "2026-01-20",
      "Transfer ke Kas DANSOS: santunan warga",
      0,
      500000,
      11308800,
      PENDING_OUT_ID,
    ],
    ...sampleLedgerRows(31, 57000, 11308800),
  ]);

  add("KAS DANSOS", 11, [
    ledgerHeader,
    ["2026-01-01", "Pindahan Bulan Desember 2025", 10568000, 0, 10568000, ""],
    [
      "2026-01-12",
      "Santunan warga sakit",
      0,
      1500000,
      9068000,
      "a0000000-0000-4000-8000-000000000013",
    ],
    ...sampleLedgerRows(41, 5000, 9068000),
  ]);

  add("KAS 17 AGUSTUS", 12, [
    ledgerHeader,
    ["2026-01-01", "Saldo Awal", 1242000, 0, 1242000, ""],
    [
      "2026-01-14",
      "Sewa tenda kegiatan 17-an",
      0,
      600000,
      642000,
      "a0000000-0000-4000-8000-000000000023",
    ],
    ...sampleLedgerRows(51, 3000, 642000),
  ]);

  add("BUKU", 13, [
    [...SUPPORTING_TABS.BUKU],
    [DEMO_BOOK_IDS.rt, "Kas RT", "KAS RT", "Kas operasional RT", "TRUE"],
    [
      DEMO_BOOK_IDS.dansos,
      "Kas DANSOS",
      "KAS DANSOS",
      "Dana sosial warga",
      "TRUE",
    ],
    [
      DEMO_BOOK_IDS.seventeen,
      "Kas 17-an",
      "KAS 17 AGUSTUS",
      "Kas kegiatan 17 Agustus",
      "TRUE",
    ],
  ]);

  add("KK", 14, [
    [...SUPPORTING_TABS.KK],
    ["c0000000-0000-4000-8000-000000000001", "01", "Budi Santoso", "TRUE", "2024-01-01"],
    ["c0000000-0000-4000-8000-000000000002", "03", "Siti Aminah", "TRUE", "2024-01-01"],
    ["c0000000-0000-4000-8000-000000000003", "07", "Agus Wijaya", "TRUE", "2024-02-01"],
    ["c0000000-0000-4000-8000-000000000004", "12", "Dewi Lestari", "TRUE", "2024-02-01"],
    ["c0000000-0000-4000-8000-000000000005", "18", "Rudi Hartono", "FALSE", "2023-06-01"],
  ]);

  add("TARIF", 15, [
    [...SUPPORTING_TABS.TARIF],
    [DEMO_RATE_2026_ID, 2026, "2026-01-01", 65000, 57000, 5000, 3000],
  ]);

  add(
    "IURAN",
    16,
    [
      [...SUPPORTING_TABS.IURAN],
      ...SAMPLE_PAID_MONTHS.map((month, index) => [
        `d0000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
        SAMPLE_RECEIPT,
        "c0000000-0000-4000-8000-000000000001",
        "2026-07-05",
        2026,
        month,
        65000,
        DEMO_RATE_2026_ID,
        "bendahara@demo.local",
      ]),
    ],
  );
  add("BEBAN", 17, [[...SUPPORTING_TABS.BEBAN]]);
  add("BEBAN_BULAN", 18, [[...SUPPORTING_TABS.BEBAN_BULAN]]);
  add("PENGATURAN", 19, [
    [...SUPPORTING_TABS.PENGATURAN],
    // Per-KK records start 1 July 2026 in the demo: Jan–Jun 2026 are the old
    // aggregate-only era and must show as "tidak tercatat per KK" (PRD §5.4).
    ["mulai_catat_per_kk", "2026-07-01"],
  ]);

  add("AUDIT", 20, [
    [...SUPPORTING_TABS.AUDIT],
    [
      "2026-01-20T02:00:00.000Z",
      "bendahara@demo.local",
      "transfer",
      PENDING_GROUP_ID,
      "transfer_pending",
      "pasangan",
      "",
      JSON.stringify({
        keluar: {
          id: PENDING_OUT_ID,
          tab: "KAS RT",
          bookId: DEMO_BOOK_IDS.rt,
        },
        masuk: {
          id: PENDING_IN_ID,
          tab: "KAS DANSOS",
          bookId: DEMO_BOOK_IDS.dansos,
        },
        nominal: 500000,
        tanggal: "2026-01-20",
      }),
    ],
  ]);

  // Demo boundary is 1 July 2026: Jan–Jun are the aggregate-only legacy era.
  add("REKAP_LEGACY", 21, [
    [...SUPPORTING_TABS.REKAP_LEGACY],
    [2026, 1, 3, 195000, 171000, 15000, 9000],
    [2026, 2, 3, 195000, 171000, 15000, 9000],
    [2026, 3, 4, 260000, 228000, 20000, 12000],
    [2026, 4, 3, 195000, 171000, 15000, 9000],
    [2026, 5, 2, 130000, 114000, 10000, 6000],
    [2026, 6, 2, 130000, 114000, 10000, 6000],
  ]);

  return sheets;
}

function createStore(): DemoStore {
  return {
    sheets: seedSheets(),
    cache: new SheetCache(),
    lock: createMemoryLock(),
  };
}

type DemoGlobal = typeof globalThis & { __kasRtDemoStore?: DemoStore };

function getStore(): DemoStore {
  const globalRef = globalThis as DemoGlobal;
  if (!globalRef.__kasRtDemoStore) {
    globalRef.__kasRtDemoStore = createStore();
  }
  return globalRef.__kasRtDemoStore;
}

/** Drop every demo change; the next request starts from the seed again. */
export function resetDemoStore(): void {
  delete (globalThis as DemoGlobal).__kasRtDemoStore;
}

export function createDemoSheetsApi(store: DemoStore = getStore()): SheetsApi {
  const getSheet = (tab: string): DemoSheet => {
    const sheet = store.sheets.get(tab);
    if (!sheet) throw new Error(`DemoSpreadsheet: tab "${tab}" tidak ada`);
    return sheet;
  };

  return {
    async getSpreadsheet(): Promise<SpreadsheetMeta> {
      return {
        title: "KAS RT DEMO",
        sheets: [...store.sheets.entries()].map(([title, sheet], index) => ({
          title,
          sheetId: sheet.sheetId,
          index,
        })),
      };
    },

    async getValues(range: string, options: ReadOptions = {}) {
      const { tab, startRow, startCol, endRow, endCol } = parseRange(range);
      const sheet = getSheet(tab);
      const render = options.valueRenderOption ?? "UNFORMATTED_VALUE";
      const stopRow = endRow ?? Math.max(sheet.rows.length, startRow - 1);
      const values: unknown[][] = [];
      for (let row = startRow; row <= stopRow; row += 1) {
        const cells: unknown[] = [];
        for (let col = startCol; col <= endCol; col += 1) {
          cells.push(readCell(sheet, row, col, render));
        }
        values.push(cells);
      }
      return values;
    },

    async appendValues(
      tab: string,
      values: unknown[][],
      _options: {
        range?: string;
        valueInputOption?: "USER_ENTERED" | "RAW";
      } = {},
    ): Promise<AppendResult> {
      const sheet = getSheet(tab);
      const firstRow = sheet.rows.length + 1;
      values.forEach((row, offset) => {
        ensureRow(sheet, firstRow + offset);
        sheet.rows[firstRow + offset - 1] = row.map(normalizeCell);
      });
      const lastRow = firstRow + values.length - 1;
      return {
        updatedRange: `${tab}!A${firstRow}:F${lastRow}`,
        updatedRows: values.length,
        rowNumber: firstRow,
      };
    },

    async updateValues(
      range: string,
      values: unknown[][],
      _options: WriteOptions = {},
    ): Promise<void> {
      const { tab, startRow, startCol } = parseRange(range);
      const sheet = getSheet(tab);
      values.forEach((row, rowOffset) => {
        const targetRow = startRow + rowOffset;
        const target = ensureRow(sheet, targetRow);
        row.forEach((cell, colOffset) => {
          target[startCol + colOffset] = normalizeCell(cell);
        });
      });
    },

    async clearValues(range: string): Promise<void> {
      const { tab, startRow, startCol, endRow, endCol } = parseRange(range);
      const sheet = getSheet(tab);
      const stopRow = endRow ?? sheet.rows.length;
      for (let row = startRow; row <= stopRow; row += 1) {
        const cells = sheet.rows[row - 1];
        if (!cells) continue;
        for (let col = startCol; col <= endCol; col += 1) {
          if (col < cells.length) cells[col] = "";
        }
      }
    },

    async batchUpdate(requests: unknown[]): Promise<void> {
      for (const raw of requests) {
        const request = raw as {
          addSheet?: { properties: { title: string } };
          deleteDimension?: {
            range: { sheetId: number; startIndex: number; endIndex: number };
          };
        };
        if (request.addSheet) {
          const title = request.addSheet.properties.title;
          const nextId =
            Math.max(0, ...[...store.sheets.values()].map((s) => s.sheetId)) + 1;
          store.sheets.set(title, { sheetId: nextId, rows: [] });
          continue;
        }
        if (request.deleteDimension) {
          const { sheetId, startIndex, endIndex } =
            request.deleteDimension.range;
          const entry = [...store.sheets.entries()].find(
            ([, sheet]) => sheet.sheetId === sheetId,
          );
          if (!entry) throw new Error("deleteDimension: sheetId tidak ada");
          entry[1].rows.splice(startIndex, endIndex - startIndex);
          continue;
        }
        throw new Error(
          `DemoSpreadsheet: request tidak dikenal ${JSON.stringify(request)}`,
        );
      }
    },
  };
}

/** The same dependency bundle the real wiring builds, backed by memory. */
export function getDemoDeps(): SheetServiceDeps {
  const store = getStore();
  const api = createDemoSheetsApi(store);
  return {
    api,
    cache: store.cache,
    lock: store.lock,
    ledgers: createLedgerRepository(api, store.cache),
    books: createBookRepository(api, store.cache),
    households: createHouseholdRepository(api, store.cache),
    rates: createRateRepository(api, store.cache),
    dues: createDuesRepository(api, store.cache),
    audit: createAuditRepository(api, store.cache),
    settings: createSettingsRepository(api, store.cache),
    legacyRecaps: createLegacyRecapRepository(api, store.cache),
  };
}

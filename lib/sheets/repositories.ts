/**
 * Sheet repositories. Server-only: these functions hold the spreadsheet ID and
 * are never imported by client components.
 */
import "server-only";
import { cellToDate, cellToNumber, findChainBreak, parseLedgerRows } from "@/lib/domain/ledger";
import type { ChainBreak } from "@/lib/domain/ledger";
import type { DuesRow, Rate } from "@/lib/domain/dues";
import type { LegacyRecapRow } from "@/lib/domain/reports";
import type { Book, Household, LedgerRow } from "@/lib/domain/types";
import type { SheetsApi } from "./api";
import type { SheetCache } from "./cache";
import { columnLetter, tabRange } from "./range";
import { sanitizeCellText } from "./sanitize";
import { SUPPORTING_TABS } from "./tabs";

export const BOOKS_CACHE_KEY = "tab:BUKU";
export const KK_CACHE_KEY = "tab:KK";
export const AUDIT_CACHE_KEY = "tab:AUDIT";
export const RATE_CACHE_KEY = "tab:TARIF";
export const DUES_CACHE_KEY = "tab:IURAN";
export const SETTINGS_CACHE_KEY = "tab:PENGATURAN";
export const LEGACY_RECAP_CACHE_KEY = "tab:REKAP_LEGACY";
export const ledgerCacheKey = (tab: string) => `tab:${tab}`;

function parseBool(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "ya", "aktif", "1", "yes"].includes(normalized)) return true;
    if (["false", "tidak", "nonaktif", "0", "no"].includes(normalized))
      return false;
  }
  return fallback;
}

function asString(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function isEmptyRow(cells: readonly unknown[]): boolean {
  return cells.every((cell) => asString(cell) === "");
}

export interface TableRow {
  rowNumber: number;
  cells: unknown[];
}

/** Read a supporting tab as rows of cells with real row numbers. */
export async function readTable(
  api: SheetsApi,
  tab: string,
  width: number,
  options: { render?: "FORMULA" | "UNFORMATTED_VALUE" } = {},
): Promise<TableRow[]> {
  const values = await api.getValues(
    tabRange(tab, `A2:${columnLetter(width - 1)}`),
    { valueRenderOption: options.render ?? "UNFORMATTED_VALUE" },
  );
  const rows: TableRow[] = [];
  values.forEach((cells, index) => {
    if (!cells || isEmptyRow(cells)) return;
    rows.push({ rowNumber: index + 2, cells });
  });
  return rows;
}

export interface LedgerRead {
  rows: LedgerRow[];
  broken: ChainBreak | null;
}

export interface LedgerRepository {
  read(tab: string, options?: { fresh?: boolean }): Promise<LedgerRead>;
  invalidate(tab: string): void;
}

export function createLedgerRepository(
  api: SheetsApi,
  cache: SheetCache,
): LedgerRepository {
  return {
    async read(tab, options = {}) {
      return cache.getOrLoad<LedgerRead>(
        ledgerCacheKey(tab),
        async () => {
          const values = await api.getValues(tabRange(tab, "A2:F"));
          const rows = parseLedgerRows(values);
          return { rows, broken: findChainBreak(rows) };
        },
        { fresh: options.fresh },
      );
    },
    invalidate(tab) {
      cache.invalidate(ledgerCacheKey(tab));
    },
  };
}

export interface BookRepository {
  list(options?: { fresh?: boolean }): Promise<Book[]>;
  table(): Promise<TableRow[]>;
  get(id: string, options?: { fresh?: boolean }): Promise<Book | null>;
  append(book: Book): Promise<void>;
  update(rowNumber: number, book: Book): Promise<void>;
  invalidate(): void;
}

export function createBookRepository(
  api: SheetsApi,
  cache: SheetCache,
): BookRepository {
  const toBooks = (table: TableRow[]): Book[] =>
    table.map(({ cells }) => ({
      id: asString(cells[0]),
      name: asString(cells[1]),
      tab: asString(cells[2]),
      description: asString(cells[3]),
      active: parseBool(cells[4], true),
    }));

  const listFresh = async (): Promise<Book[]> => {
    const table = await readTable(api, "BUKU", SUPPORTING_TABS.BUKU.length);
    return toBooks(table);
  };

  return {
    async list(options = {}) {
      return cache.getOrLoad(BOOKS_CACHE_KEY, listFresh, {
        fresh: options.fresh,
      });
    },
    async table() {
      return readTable(api, "BUKU", SUPPORTING_TABS.BUKU.length);
    },
    async get(id, options = {}) {
      return (
        (await this.list(options)).find((book) => book.id === id) ?? null
      );
    },
    async append(book) {
      await api.appendValues("BUKU", [
        [
          book.id,
          sanitizeCellText(book.name),
          sanitizeCellText(book.tab),
          sanitizeCellText(book.description),
          book.active ? "TRUE" : "FALSE",
        ],
      ]);
      cache.invalidate(BOOKS_CACHE_KEY);
    },
    async update(rowNumber, book) {
      await api.updateValues(
        tabRange("BUKU", `A${rowNumber}:E${rowNumber}`),
        [
          [
            book.id,
            sanitizeCellText(book.name),
            sanitizeCellText(book.tab),
            sanitizeCellText(book.description),
            book.active ? "TRUE" : "FALSE",
          ],
        ],
      );
      cache.invalidate(BOOKS_CACHE_KEY);
    },
    invalidate() {
      cache.invalidate(BOOKS_CACHE_KEY);
    },
  };
}

export interface HouseholdRepository {
  list(options?: { fresh?: boolean }): Promise<Household[]>;
  table(): Promise<TableRow[]>;
  get(id: string): Promise<Household | null>;
  append(input: Household): Promise<void>;
  update(rowNumber: number, input: Household): Promise<void>;
  remove(rowNumber: number, sheetId: number): Promise<void>;
  invalidate(): void;
}

export function createHouseholdRepository(
  api: SheetsApi,
  cache: SheetCache,
): HouseholdRepository {
  const toHouseholds = (table: TableRow[]): Household[] =>
    table.map(({ cells }) => ({
      id: asString(cells[0]),
      houseNo: asString(cells[1]),
      headName: asString(cells[2]),
      active: parseBool(cells[3], true),
      joinedOn: asString(cells[4]),
    }));

  const listFresh = async (): Promise<Household[]> => {
    const table = await readTable(api, "KK", SUPPORTING_TABS.KK.length);
    return toHouseholds(table);
  };

  return {
    async list(options = {}) {
      return cache.getOrLoad(KK_CACHE_KEY, listFresh, {
        fresh: options.fresh,
      });
    },
    async table() {
      return readTable(api, "KK", SUPPORTING_TABS.KK.length);
    },
    async get(id) {
      return (await this.list()).find((kk) => kk.id === id) ?? null;
    },
    async append(input) {
      await api.appendValues("KK", [
        [
          input.id,
          sanitizeCellText(input.houseNo),
          sanitizeCellText(input.headName),
          input.active ? "TRUE" : "FALSE",
          input.joinedOn,
        ],
      ]);
      cache.invalidate(KK_CACHE_KEY);
    },
    async update(rowNumber, input) {
      await api.updateValues(tabRange("KK", `A${rowNumber}:E${rowNumber}`), [
        [
          input.id,
          sanitizeCellText(input.houseNo),
          sanitizeCellText(input.headName),
          input.active ? "TRUE" : "FALSE",
          input.joinedOn,
        ],
      ]);
      cache.invalidate(KK_CACHE_KEY);
    },
    async remove(rowNumber, sheetId) {
      await api.batchUpdate([
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: "ROWS",
              startIndex: rowNumber - 1,
              endIndex: rowNumber,
            },
          },
        },
      ]);
      cache.invalidate(KK_CACHE_KEY);
    },
    invalidate() {
      cache.invalidate(KK_CACHE_KEY);
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Dues rate (TARIF) — append-only: a new rate is a new row (ADR 0007)        */
/* -------------------------------------------------------------------------- */

export interface RateRepository {
  list(options?: { fresh?: boolean }): Promise<Rate[]>;
  append(rate: Rate): Promise<void>;
  invalidate(): void;
}

function rateRowValues(rate: Rate): unknown[] {
  return [
    sanitizeCellText(rate.id),
    rate.year,
    sanitizeCellText(rate.effectiveFrom),
    rate.total,
    rate.kasRt,
    rate.dansos,
    rate.seventeen,
  ];
}

export function createRateRepository(
  api: SheetsApi,
  cache: SheetCache,
): RateRepository {
  const toRates = (table: TableRow[]): Rate[] =>
    table.map(({ cells }) => ({
      id: asString(cells[0]),
      year: cellToNumber(cells[1]),
      effectiveFrom: cellToDate(cells[2]),
      total: cellToNumber(cells[3]),
      kasRt: cellToNumber(cells[4]),
      dansos: cellToNumber(cells[5]),
      seventeen: cellToNumber(cells[6]),
    }));

  return {
    async list(options = {}) {
      return cache.getOrLoad(
        RATE_CACHE_KEY,
        async () => {
          const table = await readTable(
            api,
            "TARIF",
            SUPPORTING_TABS.TARIF.length,
          );
          return toRates(table);
        },
        { fresh: options.fresh },
      );
    },
    async append(rate) {
      await api.appendValues("TARIF", [rateRowValues(rate)], {
        range: tabRange("TARIF", "A1"),
      });
      cache.invalidate(RATE_CACHE_KEY);
    },
    invalidate() {
      cache.invalidate(RATE_CACHE_KEY);
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Settings (PENGATURAN) — key/value pairs, e.g. the go-live date             */
/* -------------------------------------------------------------------------- */

export interface SettingsRepository {
  list(options?: { fresh?: boolean }): Promise<Map<string, string>>;
  get(key: string, options?: { fresh?: boolean }): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  invalidate(): void;
}

export function createSettingsRepository(
  api: SheetsApi,
  cache: SheetCache,
): SettingsRepository {
  const toSettings = (table: TableRow[]): Map<string, string> => {
    const map = new Map<string, string>();
    for (const { cells } of table) {
      const key = asString(cells[0]);
      if (!key) continue;
      map.set(key, asString(cells[1]));
    }
    return map;
  };

  return {
    async list(options = {}) {
      return cache.getOrLoad(
        SETTINGS_CACHE_KEY,
        async () => {
          const table = await readTable(
            api,
            "PENGATURAN",
            SUPPORTING_TABS.PENGATURAN.length,
          );
          return toSettings(table);
        },
        { fresh: options.fresh },
      );
    },
    async get(key, options = {}) {
      const all = await this.list(options);
      return all.get(key) ?? null;
    },
    async set(key, value) {
      // PENGATURAN is a tiny key/value tab; a key is written once by bootstrap
      // and is not edited by normal use. Appending keeps the write budget small.
      await api.appendValues("PENGATURAN", [[sanitizeCellText(key), sanitizeCellText(value)]], {
        range: tabRange("PENGATURAN", "A1"),
      });
      cache.invalidate(SETTINGS_CACHE_KEY);
    },
    invalidate() {
      cache.invalidate(SETTINGS_CACHE_KEY);
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Dues payment (IURAN) — one row per period settled                          */
/* -------------------------------------------------------------------------- */

export interface DuesRepository {
  list(options?: { fresh?: boolean }): Promise<DuesRow[]>;
  /** One append for the whole payment (ADR 0015 call limit). */
  appendMany(rows: readonly DuesRow[]): Promise<void>;
  invalidate(): void;
}

function duesRowValues(row: DuesRow): unknown[] {
  return [
    sanitizeCellText(row.id),
    sanitizeCellText(row.receiptNo),
    sanitizeCellText(row.householdId),
    sanitizeCellText(row.date),
    row.year,
    row.month,
    row.amount,
    sanitizeCellText(row.rateId),
    sanitizeCellText(row.recordedBy),
  ];
}

export function createDuesRepository(
  api: SheetsApi,
  cache: SheetCache,
): DuesRepository {
  const toDues = (table: TableRow[]): DuesRow[] =>
    table.map(({ cells, rowNumber }) => ({
      id: asString(cells[0]),
      receiptNo: asString(cells[1]),
      householdId: asString(cells[2]),
      date: cellToDate(cells[3]),
      year: cellToNumber(cells[4]),
      month: cellToNumber(cells[5]),
      amount: cellToNumber(cells[6]),
      rateId: asString(cells[7]),
      recordedBy: asString(cells[8]),
      rowNumber,
    }));

  return {
    async list(options = {}) {
      return cache.getOrLoad(
        DUES_CACHE_KEY,
        async () => {
          const table = await readTable(
            api,
            "IURAN",
            SUPPORTING_TABS.IURAN.length,
          );
          return toDues(table);
        },
        { fresh: options.fresh },
      );
    },
    async appendMany(rows) {
      if (rows.length === 0) return;
      await api.appendValues(
        "IURAN",
        rows.map((row) => duesRowValues(row)),
        { range: tabRange("IURAN", "A1") },
      );
      cache.invalidate(DUES_CACHE_KEY);
    },
    invalidate() {
      cache.invalidate(DUES_CACHE_KEY);
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Legacy monthly recap (REKAP_LEGACY) — read-only report input (ADR 0038)    */
/* -------------------------------------------------------------------------- */

export interface LegacyRecapRepository {
  list(options?: { fresh?: boolean }): Promise<LegacyRecapRow[]>;
  invalidate(): void;
}

export function createLegacyRecapRepository(
  api: SheetsApi,
  cache: SheetCache,
): LegacyRecapRepository {
  const toRows = (table: TableRow[]): LegacyRecapRow[] =>
    table.map(({ cells, rowNumber }) => ({
      rowNumber,
      year: cellToNumber(cells[0]),
      month: cellToNumber(cells[1]),
      payerCount: cellToNumber(cells[2]),
      total: cellToNumber(cells[3]),
      kasRt: cellToNumber(cells[4]),
      dansos: cellToNumber(cells[5]),
      seventeen: cellToNumber(cells[6]),
    }));

  return {
    async list(options = {}) {
      return cache.getOrLoad(
        LEGACY_RECAP_CACHE_KEY,
        async () => {
          const table = await readTable(
            api,
            "REKAP_LEGACY",
            SUPPORTING_TABS.REKAP_LEGACY.length,
          );
          return toRows(table);
        },
        { fresh: options.fresh },
      );
    },
    invalidate() {
      cache.invalidate(LEGACY_RECAP_CACHE_KEY);
    },
  };
}

export interface AuditEntry {
  waktu: string;
  pengguna: string;
  entitas: string;
  entitasId: string;
  aksi: string;
  field: string;
  nilaiLama: string;
  nilaiBaru: string;
}

export interface TransferSide {
  id: string;
  tab: string;
  bookId: string;
}

export interface TransferPair {
  groupId: string;
  status: "pending" | "final";
  keluar: TransferSide;
  masuk: TransferSide;
  nominal: number;
  tanggal: string;
}

/* -------------------------------------------------------------------------- */
/* Dues payment markers (iuran_pending) — recovery of a half-written payment  */
/* -------------------------------------------------------------------------- */

export interface DuesPendingRow {
  id: string;
  receiptNo: string;
  householdId: string;
  date: string;
  year: number;
  month: number;
  amount: number;
  rateId: string;
}

export interface DuesPendingLedger {
  tab: string;
  label: string;
  /** First sheet row written by this payment for this tab. */
  startRow: number;
  /** Balance expected on the last row written for this tab. */
  expected: number;
  values: Array<{
    id: string;
    date: string;
    description: string;
    amountIn: number;
  }>;
}

export interface DuesPendingPayload {
  kuitansi: string;
  kk: { id: string; nomor: string; nama: string };
  tanggal: string;
  periode: string[];
  nominal: number;
  rincian: { kasRt: number; dansos: number; seventeen: number };
  recordedBy: string;
  /** Exact rows this payment writes, so recovery can continue or roll back. */
  dues: DuesPendingRow[];
  ledgers: DuesPendingLedger[];
}

/** A payment whose writes may not have finished; `pending` needs recovery. */
export interface DuesPaymentMarker {
  paymentId: string;
  status: "pending" | "final" | "cancelled";
  /** ISO timestamp of the marker row. */
  waktu: string;
  payload: DuesPendingPayload;
}

export interface AuditRepository {
  append(entry: AuditEntry): Promise<void>;
  appendMany(entries: readonly AuditEntry[]): Promise<void>;
  findTransferPair(
    transactionId: string,
    options?: { fresh?: boolean },
  ): Promise<TransferPair | null>;
  listTransfers(options?: { fresh?: boolean }): Promise<TransferPair[]>;
  findDuesPayment(
    paymentId: string,
    options?: { fresh?: boolean },
  ): Promise<DuesPaymentMarker | null>;
  listPendingDues(options?: { fresh?: boolean }): Promise<DuesPaymentMarker[]>;
  list(options?: { fresh?: boolean }): Promise<AuditEntry[]>;
}

const AUDIT_COLUMNS = SUPPORTING_TABS.AUDIT.length;

function parseTransferEntry(entry: AuditEntry): TransferPair | null {
  if (entry.entitas !== "transfer" || entry.field !== "pasangan") return null;
  try {
    const parsed = JSON.parse(entry.nilaiBaru) as {
      keluar?: { id?: string; tab?: string; bookId?: string };
      masuk?: { id?: string; tab?: string; bookId?: string };
      nominal?: number;
      tanggal?: string;
    };
    if (!parsed.keluar?.id || !parsed.masuk?.id) return null;
    return {
      groupId: entry.entitasId,
      status: entry.aksi === "transfer_pending" ? "pending" : "final",
      keluar: {
        id: parsed.keluar.id,
        tab: parsed.keluar.tab ?? "",
        bookId: parsed.keluar.bookId ?? "",
      },
      masuk: {
        id: parsed.masuk.id,
        tab: parsed.masuk.tab ?? "",
        bookId: parsed.masuk.bookId ?? "",
      },
      nominal: parsed.nominal ?? 0,
      tanggal: parsed.tanggal ?? "",
    };
  } catch {
    return null;
  }
}

function parseDuesMarker(entry: AuditEntry): DuesPaymentMarker | null {
  if (entry.entitas !== "iuran" || entry.field !== "pemulihan") return null;
  const status =
    entry.aksi === "iuran_pending"
      ? "pending"
      : entry.aksi === "iuran_batal"
        ? "cancelled"
        : entry.aksi === "iuran_final"
          ? "final"
          : null;
  if (!status) return null;
  try {
    const payload = JSON.parse(entry.nilaiBaru) as DuesPendingPayload;
    if (!payload.kuitansi) return null;
    return {
      paymentId: entry.entitasId,
      status,
      waktu: entry.waktu,
      payload,
    };
  } catch {
    return null;
  }
}

export function createAuditRepository(
  api: SheetsApi,
  cache: SheetCache,
): AuditRepository {
  const toEntry = (cells: unknown[]): AuditEntry => ({
    waktu: asString(cells[0]),
    pengguna: asString(cells[1]),
    entitas: asString(cells[2]),
    entitasId: asString(cells[3]),
    aksi: asString(cells[4]),
    field: asString(cells[5]),
    nilaiLama: asString(cells[6]),
    nilaiBaru: asString(cells[7]),
  });

  /**
   * Latest marker per payment id. Rows are appended inside the lock, so the
   * last marker for an id is its real state: pending → final, or pending →
   * cancelled (an id may be reused after a cancellation).
   */
  const listDuesMarkers = async (
    options: { fresh?: boolean },
  ): Promise<Map<string, DuesPaymentMarker>> => {
    const entries = await repository.list(options);
    const byId = new Map<string, DuesPaymentMarker>();
    for (const entry of entries) {
      const marker = parseDuesMarker(entry);
      if (!marker) continue;
      byId.set(marker.paymentId, marker);
    }
    return byId;
  };

  const repository: AuditRepository = {
    async append(entry) {
      await this.appendMany([entry]);
    },
    async appendMany(entries) {
      if (entries.length === 0) return;
      await api.appendValues(
        "AUDIT",
        entries.map((entry) => [
          entry.waktu,
          sanitizeCellText(entry.pengguna),
          sanitizeCellText(entry.entitas),
          sanitizeCellText(entry.entitasId),
          sanitizeCellText(entry.aksi),
          sanitizeCellText(entry.field),
          sanitizeCellText(entry.nilaiLama),
          sanitizeCellText(entry.nilaiBaru),
        ]),
      );
      cache.invalidate(AUDIT_CACHE_KEY);
    },
    async list(options = {}) {
      return cache.getOrLoad(
        AUDIT_CACHE_KEY,
        async () => {
          const table = await readTable(api, "AUDIT", AUDIT_COLUMNS);
          return table.map(({ cells }) => toEntry(cells));
        },
        { fresh: options.fresh },
      );
    },
    async findTransferPair(transactionId, options = {}) {
      const transfers = await this.listTransfers(options);
      return (
        transfers.find(
          (pair) =>
            pair.keluar.id === transactionId ||
            pair.masuk.id === transactionId,
        ) ?? null
      );
    },
    async listTransfers(options = {}) {
      const entries = await this.list(options);
      const pairs = entries
        .map(parseTransferEntry)
        .filter((pair): pair is TransferPair => pair !== null);
      // A final entry supersedes the pending one for the same group.
      const byGroup = new Map<string, TransferPair>();
      for (const pair of pairs) {
        const existing = byGroup.get(pair.groupId);
        if (!existing || pair.status === "final") byGroup.set(pair.groupId, pair);
      }
      return [...byGroup.values()];
    },
    async findDuesPayment(paymentId, options = {}) {
      const markers = await listDuesMarkers(options);
      return markers.get(paymentId) ?? null;
    },
    async listPendingDues(options = {}) {
      const markers = await listDuesMarkers(options);
      return [...markers.values()].filter((marker) => marker.status === "pending");
    },
  };
  return repository;
}

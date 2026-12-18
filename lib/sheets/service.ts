/**
 * Write service — the only place that appends to the ledger.
 * Server-only.
 *
 * The order of every save follows ADR 0015:
 *   lock -> read last row (fresh) -> validate -> append -> re-read & compare
 *   -> AUDIT -> release
 */
import "server-only";
import { diffLedgerRow } from "@/lib/domain/audit";
import { isUuid } from "@/lib/domain/id";
import { todayISO } from "@/lib/domain/date";
import {
  buildReceipts,
  deriveArrears,
  isReceiptNumber,
  nextReceiptSequence,
  periodCode,
  periodKey,
  periodShort,
  receiptNumber,
  receiptPrefix,
  resolvePeriods,
  resolveRecordingStart,
  splitOf,
  totalOf,
  RECORDING_START_KEY,
  type ArrearsView,
  type DuesRow,
  type Rate,
  type Receipt,
} from "@/lib/domain/dues";
import {
  balanceFormula,
  bookBalance,
  cellToNumber,
  computeNextBalance,
  findRowById,
  findRowGap,
  groupContiguousRows,
  hasId,
  nextRowNumber,
  planBalanceWrites,
} from "@/lib/domain/ledger";
import {
  derivePublicDues,
  publicDuesYears,
  resolvePublicDuesYear,
  type PublicDuesResult,
} from "@/lib/domain/public-dues";
import {
  arrearsReportYear,
  buildCashBookReport,
  buildConsolidationReport,
  buildMonthlyRecapReport,
  parseReportParams,
  selectReportBook,
  type ArrearsReport,
  type RawReportParams,
  type ReportData,
  type ResolvedReportQuery,
} from "@/lib/domain/reports";
import type {
  Book,
  DuesPaymentDraft,
  DuesPeriod,
  Household,
  LedgerRow,
  Role,
  TransactionDraft,
  TransferDraft,
} from "@/lib/domain/types";
import {
  firstError,
  validateBookInput,
  validateDuesDraft,
  validateHouseholdInput,
  validateRateInput,
  validateTransactionDraft,
  validateTransferDraft,
} from "@/lib/domain/validation";
import {
  BlankRowError,
  ChainBrokenError,
  DeleteNotAllowedError,
  DuplicateIdError,
  DuesPaymentPendingError,
  NotFoundError,
  ValidationError,
  VerificationError,
} from "@/lib/server/errors";
import type { SheetsApi } from "./api";
import type { SheetCache } from "./cache";
import type { WriteLock } from "./lock";
import { tabRange } from "./range";
import { sanitizeCellText } from "./sanitize";
import type {
  AuditRepository,
  BookRepository,
  DuesPendingPayload,
  DuesRepository,
  HouseholdRepository,
  LedgerRepository,
  LegacyRecapRepository,
  RateRepository,
  SettingsRepository,
  TableRow,
  TransferPair,
} from "./repositories";
import { readTable } from "./repositories";
import {
  isReservedTab,
  LEDGER_HEADERS,
  LEDGER_TABS,
  SUPPORTING_TABS,
  toTabName,
} from "./tabs";

export interface Actor {
  email: string;
  role: Role;
}

export interface SheetServiceDeps {
  api: SheetsApi;
  cache: SheetCache;
  lock: WriteLock;
  ledgers: LedgerRepository;
  books: BookRepository;
  households: HouseholdRepository;
  rates: RateRepository;
  dues: DuesRepository;
  audit: AuditRepository;
  settings: SettingsRepository;
  legacyRecaps: LegacyRecapRepository;
  now?: () => Date;
  newId?: () => string;
}

export interface SaveResult {
  id: string;
  rowNumber: number;
  balance: number;
}

export interface TransferResult {
  groupId: string;
  outId: string;
  inId: string;
  sourceBalance: number;
  destinationBalance: number;
}

export interface TransferPreview {
  needsConfirmation: true;
  warning: string;
}

/** What the UI needs to label and enable actions on a transfer row. */
export interface TransferStatus {
  groupId: string;
  otherBookName: string;
  /** Both rows exist and are the last row of their book. */
  deletable: boolean;
  /** Both rows exist; false means a half-written transfer to clean up. */
  complete: boolean;
}

const EPSILON = 0.005;

function clock(deps: SheetServiceDeps): Date {
  return deps.now ? deps.now() : new Date();
}

function idFactory(deps: SheetServiceDeps): string {
  return deps.newId ? deps.newId() : crypto.randomUUID();
}

function auditStamp(deps: SheetServiceDeps, actor: Actor) {
  return {
    waktu: clock(deps).toISOString(),
    pengguna: actor.email,
  };
}

interface AuditInput {
  entitas: string;
  entitasId: string;
  aksi: string;
  field?: string;
  nilaiLama?: string;
  nilaiBaru?: string;
}

function toAuditEntry(
  deps: SheetServiceDeps,
  actor: Actor,
  entry: AuditInput,
) {
  return {
    ...auditStamp(deps, actor),
    entitas: entry.entitas,
    entitasId: entry.entitasId,
    aksi: entry.aksi,
    field: entry.field ?? "",
    nilaiLama: entry.nilaiLama ?? "",
    nilaiBaru: entry.nilaiBaru ?? "",
  };
}

async function logAudit(
  deps: SheetServiceDeps,
  actor: Actor,
  entry: AuditInput,
): Promise<void> {
  await deps.audit.appendMany([toAuditEntry(deps, actor, entry)]);
}

/** One AUDIT row per changed field (Senku). */
async function logAuditMany(
  deps: SheetServiceDeps,
  actor: Actor,
  entries: readonly AuditInput[],
): Promise<void> {
  await deps.audit.appendMany(
    entries.map((entry) => toAuditEntry(deps, actor, entry)),
  );
}

/** Failure logging must never hide the original error. */
async function safeLogAudit(
  deps: SheetServiceDeps,
  actor: Actor,
  entry: AuditInput,
): Promise<void> {
  try {
    await logAudit(deps, actor, entry);
  } catch (error) {
    console.error("Gagal menulis AUDIT kegagalan:", error);
  }
}

/**
 * One ledger row. The date is written as ISO `yyyy-mm-dd`, which Sheets parses
 * unambiguously; the UI still shows dd/mm/yyyy (M4). Text is escaped so it can
 * never become a formula (T1).
 */
function ledgerRowValues(
  rowNumber: number,
  input: {
    date: string;
    description: string;
    amountIn: number;
    amountOut: number;
    id: string;
  },
): unknown[] {
  return [
    input.date,
    sanitizeCellText(input.description),
    input.amountIn > 0 ? input.amountIn : "",
    input.amountOut > 0 ? input.amountOut : "",
    balanceFormula(rowNumber),
    // Defence in depth: every caller validates the ID, but a missed path must
    // still never turn it into a live formula (N1).
    sanitizeCellText(input.id),
  ];
}

async function verifyBalance(
  deps: SheetServiceDeps,
  tab: string,
  rowNumber: number,
): Promise<number> {
  const values = await deps.api.getValues(tabRange(tab, `E${rowNumber}`));
  return cellToNumber(values[0]?.[0]);
}

async function requireBook(
  deps: SheetServiceDeps,
  bookId: string,
): Promise<Book> {
  const book = await deps.books.get(bookId, { fresh: true });
  if (!book) throw new NotFoundError("Buku kas tidak ditemukan.");
  return book;
}

/**
 * Fresh read for every write decision: the 60-second cache is for display only
 * (B2/T3). A stale row number would point a formula at the wrong row.
 */
async function requireIntactLedger(
  deps: SheetServiceDeps,
  tab: string,
): Promise<LedgerRow[]> {
  const { rows, broken } = await deps.ledgers.read(tab, { fresh: true });
  if (broken) throw new ChainBrokenError(broken);
  const gap = findRowGap(rows);
  if (gap !== null) throw new BlankRowError(gap);
  return rows;
}

function duplicateCheck(rows: readonly LedgerRow[], id: string): void {
  if (hasId(rows, id)) throw new DuplicateIdError();
}

const INVALID_ID_MESSAGE =
  "ID transaksi tidak valid. Muat ulang halaman lalu coba lagi.";

function requireValidId(id: string): void {
  if (!isUuid(id)) throw new ValidationError(INVALID_ID_MESSAGE);
}

async function transferSideExists(
  deps: SheetServiceDeps,
  side: { id: string; tab: string },
): Promise<boolean> {
  if (!side.tab || !side.id) return false;
  const { rows } = await deps.ledgers.read(side.tab, { fresh: true });
  return rows.some((row) => row.id === side.id);
}

/**
 * True only when the transfer's other row is really in the sheet. A pending
 * marker whose rows were never written is orphan noise in AUDIT and must not
 * block an unrelated row that happens to share the ID (item 8).
 */
async function transferCounterpartExists(
  deps: SheetServiceDeps,
  pair: TransferPair,
  id: string,
): Promise<boolean> {
  const other = pair.keluar.id === id ? pair.masuk : pair.keluar;
  return transferSideExists(deps, other);
}

async function withLock<T>(
  deps: SheetServiceDeps,
  holder: string,
  fn: (ctx: { renew: () => Promise<void> }) => Promise<T>,
): Promise<T> {
  const handle = await deps.lock.acquire(holder);
  try {
    return await fn({ renew: () => handle.renew() });
  } finally {
    await handle.release();
  }
}

async function requireBookRow(
  deps: SheetServiceDeps,
  id: string,
): Promise<{ book: Book; row: TableRow; books: Book[] }> {
  const books = await deps.books.list({ fresh: true });
  const table = await deps.books.table();
  const index = books.findIndex((book) => book.id === id);
  if (index < 0 || !table[index]) {
    throw new NotFoundError("Buku kas tidak ditemukan.");
  }
  return { book: books[index], row: table[index], books };
}

/* -------------------------------------------------------------------------- */
/* Books                                                                      */
/* -------------------------------------------------------------------------- */

export async function listBooks(deps: SheetServiceDeps): Promise<Book[]> {
  return deps.books.list();
}

async function ensureLedgerTab(
  deps: SheetServiceDeps,
  tab: string,
): Promise<void> {
  const meta = await deps.api.getSpreadsheet();
  if (meta.sheets.some((sheet) => sheet.title === tab)) return;
  await deps.api.batchUpdate([{ addSheet: { properties: { title: tab } } }]);
  await deps.api.updateValues(tabRange(tab, "A1:F1"), [
    [...LEDGER_HEADERS] as unknown[],
  ]);
}

function bookTabRules(books: readonly Book[], currentTab?: string) {
  return {
    existingTabs: books.map((book) => book.tab),
    reservedTabs: [...LEDGER_TABS, ...Object.keys(SUPPORTING_TABS)],
    currentTab,
  };
}

export async function createBook(
  deps: SheetServiceDeps,
  actor: Actor,
  input: { name: string; tab?: string; description?: string; active?: boolean },
): Promise<Book> {
  const tab = toTabName(input.tab?.trim() || input.name.trim());

  return withLock(deps, `${actor.email}:book:create`, async () => {
    const books = await deps.books.list({ fresh: true });
    const errors = validateBookInput(
      { name: input.name, tab, description: input.description ?? "" },
      bookTabRules(books),
    );
    if (Object.keys(errors).length > 0) {
      throw new ValidationError(
        firstError(errors) ?? "Data buku tidak valid.",
        errors,
      );
    }
    if (isReservedTab(tab)) {
      throw new ValidationError("Nama tab itu dipakai data sistem.", {
        tab: "Pilih nama tab lain.",
      });
    }

    await ensureLedgerTab(deps, tab);

    const book: Book = {
      id: idFactory(deps),
      name: input.name.trim(),
      tab,
      description: (input.description ?? "").trim(),
      active: input.active ?? true,
    };
    await deps.books.append(book);
    await logAudit(deps, actor, {
      entitas: "buku",
      entitasId: book.id,
      aksi: "create",
      field: "buku",
      nilaiBaru: JSON.stringify(book),
    });
    return book;
  });
}

export async function updateBook(
  deps: SheetServiceDeps,
  actor: Actor,
  id: string,
  input: { name: string; tab?: string; description?: string; active?: boolean },
): Promise<Book> {
  return withLock(deps, `${actor.email}:book:edit:${id}`, async () => {
    const { book: current, row, books } = await requireBookRow(deps, id);
    const tab = toTabName(input.tab?.trim() || current.tab);
    const errors = validateBookInput(
      {
        name: input.name,
        tab,
        description: input.description ?? current.description,
      },
      bookTabRules(books, current.tab),
    );
    if (Object.keys(errors).length > 0) {
      throw new ValidationError(
        firstError(errors) ?? "Data buku tidak valid.",
        errors,
      );
    }

    if (tab !== current.tab) {
      const { rows } = await deps.ledgers.read(current.tab, { fresh: true });
      if (rows.length > 0) {
        throw new ValidationError(
          "Tab buku tidak bisa diganti karena buku ini sudah punya transaksi.",
          { tab: "Tab sudah berisi transaksi." },
        );
      }
      await ensureLedgerTab(deps, tab);
    }

    const updated: Book = {
      ...current,
      name: input.name.trim(),
      tab,
      description: (input.description ?? current.description).trim(),
      active: input.active ?? current.active,
    };
    await deps.books.update(row.rowNumber, updated);
    await logAudit(deps, actor, {
      entitas: "buku",
      entitasId: id,
      aksi: "edit",
      field: "buku",
      nilaiLama: JSON.stringify(current),
      nilaiBaru: JSON.stringify(updated),
    });
    return updated;
  });
}

export async function deleteBook(
  deps: SheetServiceDeps,
  actor: Actor,
  id: string,
): Promise<void> {
  await withLock(deps, `${actor.email}:book:delete:${id}`, async () => {
    const { book, row } = await requireBookRow(deps, id);
    const { rows } = await deps.ledgers.read(book.tab, { fresh: true });
    if (rows.length > 0) {
      throw new DeleteNotAllowedError(
        "Buku kas sudah punya transaksi dan tidak bisa dihapus. Nonaktifkan saja.",
      );
    }
    const meta = await deps.api.getSpreadsheet();
    const sheet = meta.sheets.find((item) => item.title === "BUKU");
    if (!sheet) throw new NotFoundError("Tab BUKU tidak ditemukan.");
    await deps.api.batchUpdate([
      {
        deleteDimension: {
          range: {
            sheetId: sheet.sheetId,
            dimension: "ROWS",
            startIndex: row.rowNumber - 1,
            endIndex: row.rowNumber,
          },
        },
      },
    ]);
    deps.books.invalidate();
    await logAudit(deps, actor, {
      entitas: "buku",
      entitasId: id,
      aksi: "delete",
      field: "buku",
      nilaiLama: JSON.stringify(book),
    });
  });
}

/* -------------------------------------------------------------------------- */
/* Households (KK)                                                            */
/* -------------------------------------------------------------------------- */

export async function listHouseholds(
  deps: SheetServiceDeps,
): Promise<Household[]> {
  return deps.households.list();
}

export async function createHousehold(
  deps: SheetServiceDeps,
  actor: Actor,
  input: {
    houseNo: string;
    headName: string;
    active?: boolean;
    joinedOn?: string;
  },
): Promise<Household> {
  return withLock(deps, `${actor.email}:kk:create`, async () => {
    const existing = await deps.households.list({ fresh: true });
    const candidate = {
      houseNo: input.houseNo,
      headName: input.headName,
      active: input.active ?? true,
      joinedOn: input.joinedOn ?? "",
    };
    const errors = validateHouseholdInput(
      candidate,
      existing,
      undefined,
      todayISO(clock(deps)),
    );
    if (Object.keys(errors).length > 0) {
      throw new ValidationError(
        firstError(errors) ?? "Data KK tidak valid.",
        errors,
      );
    }

    const household: Household = { id: idFactory(deps), ...candidate };
    await deps.households.append(household);
    await logAudit(deps, actor, {
      entitas: "kk",
      entitasId: household.id,
      aksi: "create",
      field: "kk",
      nilaiBaru: JSON.stringify(household),
    });
    return household;
  });
}

export async function updateHousehold(
  deps: SheetServiceDeps,
  actor: Actor,
  id: string,
  input: {
    houseNo: string;
    headName: string;
    active?: boolean;
    joinedOn?: string;
  },
): Promise<Household> {
  return withLock(deps, `${actor.email}:kk:edit:${id}`, async () => {
    const existing = await deps.households.list({ fresh: true });
    const table = await deps.households.table();
    const index = existing.findIndex((kk) => kk.id === id);
    if (index < 0 || !table[index]) {
      throw new NotFoundError("KK tidak ditemukan.");
    }
    const current = existing[index];

    const candidate = {
      houseNo: input.houseNo,
      headName: input.headName,
      active: input.active ?? current.active,
      joinedOn: input.joinedOn ?? current.joinedOn,
    };
    const errors = validateHouseholdInput(
      candidate,
      existing,
      id,
      todayISO(clock(deps)),
    );
    if (Object.keys(errors).length > 0) {
      throw new ValidationError(
        firstError(errors) ?? "Data KK tidak valid.",
        errors,
      );
    }

    const updated: Household = { id, ...candidate };
    await deps.households.update(table[index].rowNumber, updated);
    await logAudit(deps, actor, {
      entitas: "kk",
      entitasId: id,
      aksi: "edit",
      field: "kk",
      nilaiLama: JSON.stringify(current),
      nilaiBaru: JSON.stringify(updated),
    });
    return updated;
  });
}

/** A KK with any IURAN row cannot be deleted; use the inactive status. */
export async function householdHasPayments(
  deps: SheetServiceDeps,
  householdId: string,
): Promise<boolean> {
  const rows = await readTable(deps.api, "IURAN", SUPPORTING_TABS.IURAN.length);
  return rows.some(({ cells }) => String(cells[2] ?? "").trim() === householdId);
}

export async function deleteHousehold(
  deps: SheetServiceDeps,
  actor: Actor,
  id: string,
): Promise<void> {
  await withLock(deps, `${actor.email}:kk:delete:${id}`, async () => {
    const existing = await deps.households.list({ fresh: true });
    const table = await deps.households.table();
    const index = existing.findIndex((kk) => kk.id === id);
    if (index < 0 || !table[index]) {
      throw new NotFoundError("KK tidak ditemukan.");
    }

    if (await householdHasPayments(deps, id)) {
      throw new DeleteNotAllowedError(
        "KK ini sudah punya pembayaran iuran dan tidak bisa dihapus. Ubah statusnya menjadi nonaktif.",
      );
    }

    const meta = await deps.api.getSpreadsheet();
    const sheet = meta.sheets.find((item) => item.title === "KK");
    if (!sheet) throw new NotFoundError("Tab KK tidak ditemukan.");
    await deps.households.remove(table[index].rowNumber, sheet.sheetId);
    await logAudit(deps, actor, {
      entitas: "kk",
      entitasId: id,
      aksi: "delete",
      field: "kk",
      nilaiLama: JSON.stringify(existing[index]),
    });
  });
}

/* -------------------------------------------------------------------------- */
/* Transactions                                                               */
/* -------------------------------------------------------------------------- */

function transactionAuditPayload(
  book: Book,
  draft: TransactionDraft,
  balance: number,
) {
  return JSON.stringify({
    buku: book.name,
    tab: book.tab,
    tanggal: draft.date,
    deskripsi: draft.description.trim(),
    jenis: draft.type,
    nominal: draft.amount,
    saldo: balance,
  });
}

export async function createTransaction(
  deps: SheetServiceDeps,
  actor: Actor,
  draft: TransactionDraft,
): Promise<SaveResult> {
  requireValidId(draft.id);
  return withLock(deps, `${actor.email}:${draft.id}`, async ({ renew }) => {
    const book = await requireBook(deps, draft.bookId);
    const errors = validateTransactionDraft(draft, {
      today: todayISO(clock(deps)),
      book,
    });
    if (Object.keys(errors).length > 0) {
      throw new ValidationError(
        firstError(errors) ?? "Transaksi tidak valid.",
        errors,
      );
    }

    const rows = await requireIntactLedger(deps, book.tab);
    duplicateCheck(rows, draft.id);

    const previous = bookBalance(rows);
    const amountIn = draft.type === "in" ? draft.amount : 0;
    const amountOut = draft.type === "out" ? draft.amount : 0;
    const expected = computeNextBalance(previous, amountIn, amountOut);
    const rowNumber = nextRowNumber(rows);

    await renew();
    const appended = await deps.api.appendValues(
      book.tab,
      [
        ledgerRowValues(rowNumber, {
          date: draft.date,
          description: draft.description.trim(),
          amountIn,
          amountOut,
          id: draft.id,
        }),
      ],
      { range: tabRange(book.tab, "A1") },
    );
    deps.ledgers.invalidate(book.tab);

    const writtenRow = appended.rowNumber || rowNumber;
    await renew();
    const actual = await verifyBalance(deps, book.tab, writtenRow);
    if (Math.abs(actual - expected) > EPSILON) {
      await safeLogAudit(deps, actor, {
        entitas: "transaksi",
        entitasId: draft.id,
        aksi: "failure",
        field: "saldo",
        nilaiLama: String(expected),
        nilaiBaru: `baris ${writtenRow}: ${actual}`,
      });
      throw new VerificationError();
    }

    await logAudit(deps, actor, {
      entitas: "transaksi",
      entitasId: draft.id,
      aksi: "create",
      field: "baris",
      nilaiBaru: transactionAuditPayload(book, draft, expected),
    });

    return { id: draft.id, rowNumber: writtenRow, balance: expected };
  });
}

export async function updateTransaction(
  deps: SheetServiceDeps,
  actor: Actor,
  draft: TransactionDraft,
): Promise<SaveResult> {
  if (!draft.id) {
    throw new ValidationError(
      "Baris lama tanpa ID hanya bisa diubah langsung di spreadsheet.",
    );
  }
  requireValidId(draft.id);

  return withLock(deps, `${actor.email}:edit:${draft.id}`, async ({ renew }) => {
    const book = await requireBook(deps, draft.bookId);
    const errors = validateTransactionDraft(draft, {
      today: todayISO(clock(deps)),
      book,
    });
    if (Object.keys(errors).length > 0) {
      throw new ValidationError(
        firstError(errors) ?? "Transaksi tidak valid.",
        errors,
      );
    }

    const rows = await requireIntactLedger(deps, book.tab);
    const before = findRowById(rows, draft.id);
    if (!before) {
      throw new NotFoundError("Transaksi tidak ditemukan di buku ini.");
    }

    const transferPair = await deps.audit.findTransferPair(draft.id, {
      fresh: true,
    });
    if (
      transferPair &&
      (await transferCounterpartExists(deps, transferPair, draft.id))
    ) {
      throw new ValidationError(
        "Transaksi transfer tidak bisa diedit karena harus tetap sepasang. Hapus transfernya lalu buat transfer baru.",
      );
    }

    const amountIn = draft.type === "in" ? draft.amount : 0;
    const amountOut = draft.type === "out" ? draft.amount : 0;
    const changes = diffLedgerRow(before, {
      date: draft.date,
      description: draft.description.trim(),
      amountIn,
      amountOut,
    });

    const index = rows.findIndex((row) => row.id === draft.id);
    const lastRow = rows[rows.length - 1];

    if (changes.length === 0) {
      return {
        id: draft.id,
        rowNumber: before.rowNumber,
        balance: lastRow.balance,
      };
    }

    await renew();
    await deps.api.updateValues(
      tabRange(book.tab, `A${before.rowNumber}:F${before.rowNumber}`),
      [
        ledgerRowValues(before.rowNumber, {
          date: draft.date,
          description: draft.description.trim(),
          amountIn,
          amountOut,
          id: before.id,
        }),
      ],
    );

    // Only rewrite the Saldo cells whose value actually changes.
    const writes = planBalanceWrites(rows, index, amountIn, amountOut);
    for (const group of groupContiguousRows(writes)) {
      const start = group[0].rowNumber;
      const end = group[group.length - 1].rowNumber;
      await deps.api.updateValues(tabRange(book.tab, `E${start}:E${end}`), [
        ...group.map((write) => [write.formula]),
      ]);
    }
    deps.ledgers.invalidate(book.tab);

    let expectedLast = lastRow.balance;
    if (writes.length > 0) {
      expectedLast = writes[writes.length - 1].expected;
    }

    await renew();
    const actualLast = await verifyBalance(deps, book.tab, lastRow.rowNumber);
    if (Math.abs(actualLast - expectedLast) > EPSILON) {
      await safeLogAudit(deps, actor, {
        entitas: "transaksi",
        entitasId: draft.id,
        aksi: "failure",
        field: "saldo",
        nilaiLama: String(expectedLast),
        nilaiBaru: `baris ${lastRow.rowNumber}: ${actualLast}`,
      });
      throw new VerificationError();
    }

    await logAuditMany(
      deps,
      actor,
      changes.map((change) => ({
        entitas: "transaksi",
        entitasId: draft.id,
        aksi: "edit",
        field: change.field,
        nilaiLama: change.oldValue,
        nilaiBaru: change.newValue,
      })),
    );

    return {
      id: draft.id,
      rowNumber: before.rowNumber,
      balance: expectedLast,
    };
  });
}

export async function deleteTransaction(
  deps: SheetServiceDeps,
  actor: Actor,
  input: { id: string; bookId: string },
): Promise<{ deleted: string[] }> {
  if (!input.id) {
    throw new ValidationError(
      "Baris lama tanpa ID hanya bisa dihapus langsung di spreadsheet.",
    );
  }
  requireValidId(input.id);

  return withLock(
    deps,
    `${actor.email}:delete:${input.id}`,
    async () => {
      const pair = await deps.audit.findTransferPair(input.id, { fresh: true });
      if (pair) {
        const present =
          (await transferSideExists(deps, pair.keluar)) ||
          (await transferSideExists(deps, pair.masuk));
        // An orphan pending marker (no rows) is ignored; the ordinary path then
        // reports the row as not found.
        if (present) return await deleteTransferRows(deps, actor, pair);
      }

      const book = await requireBook(deps, input.bookId);
      const rows = await requireIntactLedger(deps, book.tab);
      const target = findRowById(rows, input.id);
      if (!target) throw new NotFoundError("Transaksi tidak ditemukan.");
      const last = rows[rows.length - 1];
      if (target.rowNumber !== last.rowNumber) {
        throw new DeleteNotAllowedError(
          "Hanya transaksi terakhir di buku ini yang boleh dihapus. Untuk transaksi lama, gunakan edit.",
        );
      }

      const meta = await deps.api.getSpreadsheet();
      const sheet = meta.sheets.find((item) => item.title === book.tab);
      if (!sheet) throw new NotFoundError("Tab buku tidak ditemukan.");

      await deps.api.batchUpdate([
        {
          deleteDimension: {
            range: {
              sheetId: sheet.sheetId,
              dimension: "ROWS",
              startIndex: target.rowNumber - 1,
              endIndex: target.rowNumber,
            },
          },
        },
      ]);
      deps.ledgers.invalidate(book.tab);

      await logAudit(deps, actor, {
        entitas: "transaksi",
        entitasId: target.id,
        aksi: "delete",
        field: "baris",
        nilaiLama: JSON.stringify({
          buku: book.name,
          tanggal: target.date,
          deskripsi: target.description,
          masuk: target.amountIn,
          keluar: target.amountOut,
          saldo: target.balance,
        }),
      });

      return { deleted: [target.id] };
    },
  );
}

/* -------------------------------------------------------------------------- */
/* Transfers                                                                  */
/* -------------------------------------------------------------------------- */

export async function createTransfer(
  deps: SheetServiceDeps,
  actor: Actor,
  draft: TransferDraft,
  options: { force?: boolean } = {},
): Promise<TransferResult | TransferPreview> {
  requireValidId(draft.outId);
  requireValidId(draft.inId);
  if (draft.outId === draft.inId) {
    throw new ValidationError("ID kedua sisi transfer harus berbeda.");
  }
  return withLock(
    deps,
    `${actor.email}:transfer:${draft.outId}`,
    async ({ renew }) => {
      const source = await requireBook(deps, draft.sourceBookId);
      const destination = await requireBook(deps, draft.destinationBookId);
      const sourceRows = await requireIntactLedger(deps, source.tab);
      const destinationRows = await requireIntactLedger(deps, destination.tab);
      const sourceBalance = bookBalance(sourceRows);

      const validation = validateTransferDraft(draft, {
        today: todayISO(clock(deps)),
        source,
        destination,
        sourceBalance,
      });
      if (Object.keys(validation.errors).length > 0) {
        throw new ValidationError(
          firstError(validation.errors) ?? "Transfer tidak valid.",
          validation.errors,
        );
      }
      if (validation.warning && !options.force) {
        return { needsConfirmation: true, warning: validation.warning };
      }

      duplicateCheck(sourceRows, draft.outId);
      duplicateCheck(destinationRows, draft.inId);
      if (draft.outId === draft.inId) {
        throw new ValidationError("ID kedua sisi transfer harus berbeda.");
      }

      const outRowNumber = nextRowNumber(sourceRows);
      const inRowNumber = nextRowNumber(destinationRows);
      const outBalance = computeNextBalance(sourceBalance, 0, draft.amount);
      const inBalance = computeNextBalance(
        bookBalance(destinationRows),
        draft.amount,
        0,
      );
      const description = draft.description.trim();
      const groupId = idFactory(deps);

      // Write the pairing marker BEFORE the rows. If verification fails later,
      // both rows are still linked and can be found and removed as a pair (M1).
      const pairing = JSON.stringify({
        keluar: { id: draft.outId, tab: source.tab, bookId: source.id },
        masuk: {
          id: draft.inId,
          tab: destination.tab,
          bookId: destination.id,
        },
        nominal: draft.amount,
        tanggal: draft.date,
      });
      await logAudit(deps, actor, {
        entitas: "transfer",
        entitasId: groupId,
        aksi: "transfer_pending",
        field: "pasangan",
        nilaiBaru: pairing,
      });

      try {
        await renew();
        const appendedOut = await deps.api.appendValues(
          source.tab,
          [
            ledgerRowValues(outRowNumber, {
              date: draft.date,
              description: `Transfer ke ${destination.name}: ${description}`,
              amountIn: 0,
              amountOut: draft.amount,
              id: draft.outId,
            }),
          ],
          { range: tabRange(source.tab, "A1") },
        );
        deps.ledgers.invalidate(source.tab);

        await renew();
        const appendedIn = await deps.api.appendValues(
          destination.tab,
          [
            ledgerRowValues(inRowNumber, {
              date: draft.date,
              description: `Transfer dari ${source.name}: ${description}`,
              amountIn: draft.amount,
              amountOut: 0,
              id: draft.inId,
            }),
          ],
          { range: tabRange(destination.tab, "A1") },
        );
        deps.ledgers.invalidate(destination.tab);

        const writtenOut = appendedOut.rowNumber || outRowNumber;
        const writtenIn = appendedIn.rowNumber || inRowNumber;
        await renew();
        const actualOut = await verifyBalance(deps, source.tab, writtenOut);
        const actualIn = await verifyBalance(
          deps,
          destination.tab,
          writtenIn,
        );

        if (
          Math.abs(actualOut - outBalance) > EPSILON ||
          Math.abs(actualIn - inBalance) > EPSILON
        ) {
          await safeLogAudit(deps, actor, {
            entitas: "transfer",
            entitasId: groupId,
            aksi: "failure",
            field: "saldo",
            nilaiLama: `keluar ${outBalance}; masuk ${inBalance}`,
            nilaiBaru: `keluar ${actualOut}; masuk ${actualIn}`,
          });
          throw new VerificationError(
            "Transfer sudah ditulis tetapi saldo belum cocok. Muat ulang untuk memeriksa kedua buku; jangan simpan ulang.",
          );
        }
      } catch (error) {
        if (!(error instanceof VerificationError)) {
          // The append itself failed: record it so the pending pair is visible.
          await safeLogAudit(deps, actor, {
            entitas: "transfer",
            entitasId: groupId,
            aksi: "failure",
            field: "tulis",
            nilaiLama: pairing,
            nilaiBaru: error instanceof Error ? error.message : "unknown",
          });
        }
        throw error;
      }

      await logAudit(deps, actor, {
        entitas: "transfer",
        entitasId: groupId,
        aksi: "transfer",
        field: "pasangan",
        nilaiBaru: pairing,
      });

      return {
        groupId,
        outId: draft.outId,
        inId: draft.inId,
        sourceBalance: outBalance,
        destinationBalance: inBalance,
      };
    },
  );
}

async function deleteTransferRows(
  deps: SheetServiceDeps,
  actor: Actor,
  pair: TransferPair,
): Promise<{ deleted: string[] }> {
  const sourceRows = await requireIntactLedger(deps, pair.keluar.tab);
  const destinationRows = await requireIntactLedger(deps, pair.masuk.tab);
  const outRow = findRowById(sourceRows, pair.keluar.id);
  const inRow = findRowById(destinationRows, pair.masuk.id);

  const books = await deps.books.list();
  const otherBookName =
    books.find((book) => book.tab === pair.masuk.tab)?.name ?? pair.masuk.tab;
  const otherSourceName =
    books.find((book) => book.tab === pair.keluar.tab)?.name ?? pair.keluar.tab;

  // Half-written transfer (one side missing): remove the side that exists so no
  // orphan row is left behind, provided it is the last row of its book.
  if (!outRow || !inRow) {
    const existing = outRow ?? inRow;
    if (!existing) {
      throw new NotFoundError(
        "Kedua baris transfer tidak ditemukan. Tidak ada yang perlu dihapus.",
      );
    }
    const rows = outRow ? sourceRows : destinationRows;
    const tab = outRow ? pair.keluar.tab : pair.masuk.tab;
    const bookName = outRow ? otherSourceName : otherBookName;
    if (existing.rowNumber !== rows[rows.length - 1].rowNumber) {
      throw new DeleteNotAllowedError(
        `Sisi transfer yang tersisa di ${bookName} bukan baris terakhir, jadi tidak bisa dihapus.`,
      );
    }
    const meta = await deps.api.getSpreadsheet();
    const sheet = meta.sheets.find((item) => item.title === tab);
    if (!sheet) throw new NotFoundError("Tab buku tidak ditemukan.");
    await deps.api.batchUpdate([
      {
        deleteDimension: {
          range: {
            sheetId: sheet.sheetId,
            dimension: "ROWS",
            startIndex: existing.rowNumber - 1,
            endIndex: existing.rowNumber,
          },
        },
      },
    ]);
    deps.ledgers.invalidate(tab);
    await logAudit(deps, actor, {
      entitas: "transfer",
      entitasId: pair.groupId,
      aksi: "delete",
      field: "pasangan",
      nilaiLama: JSON.stringify({ tidakLengkap: true, dihapus: existing.id }),
    });
    return { deleted: [existing.id] };
  }

  if (outRow.rowNumber !== sourceRows[sourceRows.length - 1].rowNumber) {
    throw new DeleteNotAllowedError(
      `Transfer hanya bisa dihapus bila kedua sisinya transaksi terakhir. Sisi keluar di ${otherSourceName} bukan baris terakhir.`,
    );
  }
  if (inRow.rowNumber !== destinationRows[destinationRows.length - 1].rowNumber) {
    throw new DeleteNotAllowedError(
      `Transfer hanya bisa dihapus bila kedua sisinya transaksi terakhir. Sisi masuk di ${otherBookName} bukan baris terakhir.`,
    );
  }

  const meta = await deps.api.getSpreadsheet();
  const outSheet = meta.sheets.find((item) => item.title === pair.keluar.tab);
  const inSheet = meta.sheets.find((item) => item.title === pair.masuk.tab);
  if (!outSheet || !inSheet) throw new NotFoundError("Tab buku tidak ditemukan.");

  await deps.api.batchUpdate([
    {
      deleteDimension: {
        range: {
          sheetId: outSheet.sheetId,
          dimension: "ROWS",
          startIndex: outRow.rowNumber - 1,
          endIndex: outRow.rowNumber,
        },
      },
    },
    {
      deleteDimension: {
        range: {
          sheetId: inSheet.sheetId,
          dimension: "ROWS",
          startIndex: inRow.rowNumber - 1,
          endIndex: inRow.rowNumber,
        },
      },
    },
  ]);
  deps.ledgers.invalidate(pair.keluar.tab);
  deps.ledgers.invalidate(pair.masuk.tab);

  await logAudit(deps, actor, {
    entitas: "transfer",
    entitasId: pair.groupId,
    aksi: "delete",
    field: "pasangan",
    nilaiLama: JSON.stringify({ keluar: pair.keluar, masuk: pair.masuk }),
  });

  return { deleted: [pair.keluar.id, pair.masuk.id] };
}

/**
 * Pairing and last-row state for every transfer, so the list can label rows
 * from data instead of guessing from the description (Nanami #10/#11).
 */
export async function getTransferStatuses(
  deps: SheetServiceDeps,
): Promise<Map<string, TransferStatus>> {
  const books = await deps.books.list();
  const ledgers = new Map<string, LedgerRow[]>();
  for (const book of books) {
    const { rows } = await deps.ledgers.read(book.tab);
    ledgers.set(book.tab, rows);
  }
  const bookName = (tab: string) =>
    books.find((book) => book.tab === tab)?.name ?? tab;

  const transfers = await deps.audit.listTransfers();
  const statuses = new Map<string, TransferStatus>();
  for (const pair of transfers) {
    const outRows = ledgers.get(pair.keluar.tab) ?? [];
    const inRows = ledgers.get(pair.masuk.tab) ?? [];
    const outRow = outRows.find((row) => row.id === pair.keluar.id);
    const inRow = inRows.find((row) => row.id === pair.masuk.id);
    // A pending marker whose rows were never written has nothing to show.
    if (!outRow && !inRow) continue;
    const complete = Boolean(outRow && inRow);
    const outIsLast =
      Boolean(outRow) &&
      outRow!.rowNumber === outRows[outRows.length - 1]?.rowNumber;
    const inIsLast =
      Boolean(inRow) &&
      inRow!.rowNumber === inRows[inRows.length - 1]?.rowNumber;
    // A complete pair needs both sides to be last; a half-written pair can
    // still remove the side that exists (M1 recovery).
    const deletable = complete ? outIsLast && inIsLast : outIsLast || inIsLast;

    statuses.set(pair.keluar.id, {
      groupId: pair.groupId,
      otherBookName: bookName(pair.masuk.tab),
      deletable,
      complete,
    });
    statuses.set(pair.masuk.id, {
      groupId: pair.groupId,
      otherBookName: bookName(pair.keluar.tab),
      deletable,
      complete,
    });
  }
  return statuses;
}

/* -------------------------------------------------------------------------- */
/* Rates (TARIF) — append-only, a change is a new row (ADR 0007)              */
/* -------------------------------------------------------------------------- */

export interface RateInput {
  year: number;
  effectiveFrom: string;
  total: number;
  kasRt: number;
  dansos: number;
  seventeen: number;
}

export async function listRates(deps: SheetServiceDeps): Promise<Rate[]> {
  return deps.rates.list();
}

/**
 * Add one rate row. Old rows are never edited: a new effective date creates a
 * new row and the previous one keeps valuating the periods it already covered.
 */
export async function createRate(
  deps: SheetServiceDeps,
  actor: Actor,
  input: RateInput,
): Promise<Rate> {
  return withLock(deps, `${actor.email}:tarif:create`, async ({ renew }) => {
    const existing = await deps.rates.list({ fresh: true });
    const errors = validateRateInput(input, { existing });
    if (Object.keys(errors).length > 0) {
      throw new ValidationError(
        firstError(errors) ?? "Tarif tidak valid.",
        errors,
      );
    }

    const rate: Rate = {
      id: idFactory(deps),
      year: input.year,
      effectiveFrom: input.effectiveFrom,
      total: input.total,
      kasRt: input.kasRt,
      dansos: input.dansos,
      seventeen: input.seventeen,
    };

    await renew();
    await deps.rates.append(rate);

    const written = (await deps.rates.list({ fresh: true })).find(
      (item) => item.id === rate.id,
    );
    if (!written) {
      await safeLogAudit(deps, actor, {
        entitas: "tarif",
        entitasId: rate.id,
        aksi: "failure",
        field: "baris",
        nilaiLama: "",
        nilaiBaru: "baris tidak terbaca kembali",
      });
      throw new VerificationError(
        "Tarif sudah ditulis tetapi tidak terbaca kembali. Muat ulang untuk memeriksa tab TARIF; jangan simpan ulang.",
      );
    }

    await logAudit(deps, actor, {
      entitas: "tarif",
      entitasId: rate.id,
      aksi: "create",
      field: "tarif",
      nilaiBaru: JSON.stringify({
        tahun: rate.year,
        berlakuDari: rate.effectiveFrom,
        total: rate.total,
        kasRt: rate.kasRt,
        dansos: rate.dansos,
        seventeen: rate.seventeen,
      }),
    });
    return written;
  });
}

/* -------------------------------------------------------------------------- */
/* Dues payment (IURAN)                                                       */
/* -------------------------------------------------------------------------- */

/** Where each part of a rate lands: one ledger row per period, per book. */
const SPLIT_TARGETS = [
  { key: "kasRt", tab: "KAS RT", label: "Kas RT" },
  { key: "dansos", tab: "KAS DANSOS", label: "DANSOS" },
  { key: "seventeen", tab: "KAS 17 AGUSTUS", label: "17-an" },
] as const;

type SplitKey = (typeof SPLIT_TARGETS)[number]["key"];

export interface DuesPaymentResult {
  receiptNo: string;
  householdId: string;
  date: string;
  periods: DuesPeriod[];
  amount: number;
  split: { kasRt: number; dansos: number; seventeen: number };
}

/** How much of a pending payment is already in the sheet. */
export interface DuesRecoveryState {
  paymentId: string;
  receiptNo: string;
  household: { id: string; houseNo: string; headName: string };
  date: string;
  /** Periods in short form ("07/2026") for display. */
  periods: string[];
  /** The same periods as form codes ("2026-07"). */
  periodCodes: string[];
  amount: number;
  split: { kasRt: number; dansos: number; seventeen: number };
  /** false when some rows exist but the payment was never verified. */
  verified: boolean;
  /** Rows already written per tab, e.g. { IURAN: "2/2", "KAS RT": "1/2" }. */
  written: Record<string, string>;
}

function markerPayload(
  input: {
    receiptNo: string;
    household: Household;
    date: string;
    periods: readonly DuesPeriod[];
    amount: number;
    split: { kasRt: number; dansos: number; seventeen: number };
    recordedBy: string;
  },
  duesToWrite: readonly DuesRow[],
  ledgerWrites: ReadonlyArray<{
    plan: { tab: string; label: string; startRow: number; expected: number };
    values: unknown[][];
  }>,
): DuesPendingPayload {
  return {
    kuitansi: input.receiptNo,
    kk: {
      id: input.household.id,
      nomor: input.household.houseNo,
      nama: input.household.headName,
    },
    tanggal: input.date,
    periode: input.periods.map((period) => periodShort(period.year, period.month)),
    nominal: input.amount,
    rincian: input.split,
    recordedBy: input.recordedBy,
    dues: duesToWrite.map((row) => ({
      id: row.id,
      receiptNo: row.receiptNo,
      householdId: row.householdId,
      date: row.date,
      year: row.year,
      month: row.month,
      amount: row.amount,
      rateId: row.rateId,
    })),
    ledgers: ledgerWrites.map((write) => ({
      tab: write.plan.tab,
      label: write.plan.label,
      startRow: write.plan.startRow,
      expected: write.plan.expected,
      values: write.values.map((cells) => ({
        id: String(cells[5] ?? ""),
        date: String(cells[0] ?? ""),
        description: String(cells[1] ?? ""),
        amountIn: Number(cells[2] ?? 0),
      })),
    })),
  };
}

async function writeDuesMarker(
  deps: SheetServiceDeps,
  actor: Actor,
  paymentId: string,
  aksi: "iuran_pending" | "iuran_final" | "iuran_batal",
  payload: DuesPendingPayload,
): Promise<void> {
  await logAudit(deps, actor, {
    entitas: "iuran",
    entitasId: paymentId,
    aksi,
    field: "pemulihan",
    nilaiBaru: JSON.stringify(payload),
  });
}

/**
 * What a tab of a pending payment already contains.
 *  - "missing": none of the rows are there, so the append can run;
 *  - "complete": every row is there;
 *  - "partial": some are, which the per-tab append cannot produce — stop and
 *    let the treasurer cancel or check the sheet by hand.
 */
function tabState(
  expectedIds: readonly string[],
  presentIds: ReadonlySet<string>,
): "missing" | "complete" | "partial" {
  const found = expectedIds.filter((id) => presentIds.has(id)).length;
  if (found === 0) return "missing";
  if (found === expectedIds.length) return "complete";
  return "partial";
}

async function presentDuesIds(
  deps: SheetServiceDeps,
): Promise<{ rows: DuesRow[]; ids: Set<string> }> {
  const rows = await deps.dues.list({ fresh: true });
  return { rows, ids: new Set(rows.map((row) => row.id)) };
}

async function presentLedgerIds(
  deps: SheetServiceDeps,
  tab: string,
): Promise<{ rows: LedgerRow[]; ids: Set<string> }> {
  const { rows } = await deps.ledgers.read(tab, { fresh: true });
  return { rows, ids: new Set(rows.map((row) => row.id)) };
}

function ledgerValuesFromPayload(
  startRow: number,
  values: DuesPendingPayload["ledgers"][number]["values"],
): unknown[][] {
  return values.map((value, index) =>
    ledgerRowValues(startRow + index, {
      date: value.date,
      description: value.description,
      amountIn: value.amountIn,
      amountOut: 0,
      id: value.id,
    }),
  );
}

/**
 * Record one payment for one or more periods (ADR 0010).
 *
 * Write budget (ADR 0015): the rows of the whole payment are collected per tab
 * and appended once per tab — IURAN plus the three ledgers, four appends in
 * total, no matter how many periods are ticked.
 *
 * A half-written payment is never left invisible: `iuran_pending` is written
 * inside the lock before the first append (the transfer_pending pattern), and
 * `resumeDuesPayment` / `cancelDuesPayment` finish or roll it back. The same id
 * is refused only once the payment is final.
 */
export async function createDuesPayment(
  deps: SheetServiceDeps,
  actor: Actor,
  draft: DuesPaymentDraft,
): Promise<DuesPaymentResult> {
  requireValidId(draft.id);
  return withLock(
    deps,
    `${actor.email}:iuran:${draft.id}`,
    async ({ renew }) => {
      const today = todayISO(clock(deps));
      const households = await deps.households.list({ fresh: true });
      const rates = await deps.rates.list({ fresh: true });
      const existingDues = await deps.dues.list({ fresh: true });
      const books = await deps.books.list({ fresh: true });

      const household =
        households.find((item) => item.id === draft.householdId) ?? null;
      const paidPeriods = new Set(
        existingDues
          .filter((row) => row.householdId === draft.householdId)
          .map((row) => periodCode(row.year, row.month)),
      );

      // A pending payment with this id must be finished or cancelled first;
      // only a final one counts as "already saved" (P1-2).
      const marker = await deps.audit.findDuesPayment(draft.id, { fresh: true });
      if (marker?.status === "final") {
        throw new DuplicateIdError(
          "Pembayaran iuran ini sudah tersimpan. Muat ulang halaman sebelum menyimpan lagi.",
        );
      }
      if (marker?.status === "pending") {
        throw new DuesPaymentPendingError();
      }
      if (existingDues.some((row) => row.id === draft.id)) {
        throw new DuplicateIdError(
          "Pembayaran iuran ini sudah tersimpan. Muat ulang halaman sebelum menyimpan lagi.",
        );
      }

      // An unfinished payment for the same KK and periods must be resolved
      // first, otherwise its IURAN rows make these periods look paid and the
      // treasurer only sees a confusing "sudah dibayar" (P1-2).
      const pendingDues = await deps.audit.listPendingDues({ fresh: true });
      const requested = new Set(
        (draft.periods ?? []).map((period) =>
          periodShort(period.year, period.month),
        ),
      );
      const overlap = pendingDues.find(
        (item) =>
          item.payload.kk.id === draft.householdId &&
          item.payload.periode.some((code) => requested.has(code)),
      );
      if (overlap) {
        throw new DuesPaymentPendingError(
          `Masih ada pembayaran tertunda ${overlap.payload.kuitansi} untuk KK dan periode ini. Buka halaman Iuran → Pembayaran tertunda, lalu pilih Lanjutkan atau Batalkan sebelum mencatat pembayaran baru.`,
        );
      }

      const errors = validateDuesDraft(draft, {
        today,
        household,
        rates,
        paidPeriods,
        recordingStartsOn: resolveRecordingStart({
          configured: await deps.settings.get(RECORDING_START_KEY),
          today,
        }),
      });
      if (Object.keys(errors).length > 0) {
        throw new ValidationError(
          firstError(errors) ?? "Pembayaran iuran tidak valid.",
          errors,
        );
      }
      if (!household) throw new NotFoundError("KK tidak ditemukan.");

      const periods = [...draft.periods].sort(
        (a, b) => periodKey(a.year, a.month) - periodKey(b.year, b.month),
      );
      const resolved = resolvePeriods(rates, periods);
      const amount = totalOf(resolved);
      const split = splitOf(resolved);

      const targets = SPLIT_TARGETS.map((target) => {
        const book = books.find((item) => item.tab === target.tab);
        if (!book) {
          throw new NotFoundError(
            `Buku kas ${target.label} tidak ditemukan. Buku kas wajib ada sebelum iuran dicatat.`,
          );
        }
        return { ...target, book };
      });

      // Fresh reads inside the lock: row numbers and balances must be current.
      const plans: Array<{
        key: SplitKey;
        tab: string;
        label: string;
        book: Book;
        startRow: number;
        expected: number;
        value: number;
      }> = [];
      for (const target of targets) {
        const rows = await requireIntactLedger(deps, target.book.tab);
        const value = split[target.key];
        plans.push({
          ...target,
          startRow: nextRowNumber(rows),
          expected: computeNextBalance(bookBalance(rows), value, 0),
          value,
        });
      }

      // A receipt number is a reservation, not just a label: a pending payment
      // already owns its number even when its IURAN rows are not written yet.
      // Counting only existing rows would hand the same number to another KK
      // (P1, Senku re-review).
      const receiptNo = receiptNumber(
        draft.date,
        nextReceiptSequence(
          [
            ...existingDues.map((row) => row.receiptNo),
            ...pendingDues.map((item) => item.payload.kuitansi),
          ],
          receiptPrefix(draft.date),
        ),
      );

      const duesToWrite: DuesRow[] = periods.map((period, index) => {
        const rate = resolved[index].rate;
        if (!rate) {
          throw new ValidationError(
            `Belum ada tarif untuk periode ${periodShort(period.year, period.month)}. Tambahkan tarif dulu di halaman Tarif.`,
          );
        }
        return {
          // The first row carries the idempotency key of the whole payment.
          id: index === 0 ? draft.id : idFactory(deps),
          receiptNo,
          householdId: draft.householdId,
          date: draft.date,
          year: period.year,
          month: period.month,
          amount: rate.total,
          rateId: rate.id,
          recordedBy: actor.email,
          rowNumber: 0,
        };
      });

      const ledgerWrites = plans.map((plan) => ({
        plan,
        values: periods.map((period, index) => {
          const rate = resolved[index].rate;
          if (!rate) throw new ValidationError("Tarif periode tidak ditemukan.");
          return ledgerRowValues(plan.startRow + index, {
            date: draft.date,
            description: `Iuran ${periodShort(period.year, period.month)} - ${household.houseNo} ${household.headName} (${receiptNo})`,
            amountIn: rate[plan.key],
            amountOut: 0,
            id: idFactory(deps),
          });
        }),
      }));

      const payload = markerPayload(
        {
          receiptNo,
          household,
          date: draft.date,
          periods,
          amount,
          split,
          recordedBy: actor.email,
        },
        duesToWrite,
        ledgerWrites,
      );

      // Mark the payment before the first append: a crash from here on leaves a
      // marker the treasurer can act on (P1-2).
      await writeDuesMarker(deps, actor, draft.id, "iuran_pending", payload);

      try {
        // 1) IURAN: one append for every period of this payment.
        await renew();
        await deps.dues.appendMany(duesToWrite);
        deps.dues.invalidate();

        // 2) The three ledgers: one append each, all periods in one call.
        for (const write of ledgerWrites) {
          await renew();
          await deps.api.appendValues(write.plan.tab, write.values, {
            range: tabRange(write.plan.tab, "A1"),
          });
          deps.ledgers.invalidate(write.plan.tab);
        }

        // 3) Re-read and verify. A failure stops here: never append again.
        await renew();
        const problems = await verifyDuesWrites(
          deps,
          duesToWrite,
          ledgerWrites.map((write) => ({
            tab: write.plan.tab,
            label: write.plan.label,
            lastRow: write.plan.startRow + write.values.length - 1,
            expected: write.plan.expected,
          })),
          receiptNo,
        );

        if (problems.length > 0) {
          await safeLogAudit(deps, actor, {
            entitas: "iuran",
            entitasId: draft.id,
            aksi: "failure",
            field: "saldo",
            nilaiLama: JSON.stringify({
              kuitansi: receiptNo,
              total: amount,
              rincian: split,
            }),
            nilaiBaru: problems.join("; "),
          });
          throw new VerificationError(
            `Pembayaran ${receiptNo} sudah ditulis tetapi saldo buku belum cocok. Jangan simpan ulang; buka halaman Iuran → Pembayaran tertunda untuk membatalkan atau memeriksa.`,
          );
        }
      } catch (error) {
        if (error instanceof VerificationError) {
          // Rows exist but do not match: keep the honest "unverified" result,
          // and the marker already tells the treasurer where to recover.
          throw error;
        }
        await safeLogAudit(deps, actor, {
          entitas: "iuran",
          entitasId: draft.id,
          aksi: "failure",
          field: "tulis",
          nilaiLama: receiptNo,
          nilaiBaru: error instanceof Error ? error.message : "unknown",
        });
        // A row may already be written: the same id may not be reused blindly.
        throw new DuesPaymentPendingError(
          `Pembayaran ${receiptNo} belum selesai ditulis. Buka halaman Iuran → Pembayaran tertunda, lalu pilih Lanjutkan atau Batalkan. Jangan membuat pembayaran baru.`,
        );
      }

      try {
        await writeDuesMarker(deps, actor, draft.id, "iuran_final", payload);
      } catch (error) {
        // Rows and balances are fine but the payment never became final: keep
        // the recovery path instead of a generic failure.
        console.error("Gagal menandai pembayaran iuran final:", error);
        throw new DuesPaymentPendingError(
          `Pembayaran ${receiptNo} sudah tertulis dan saldonya cocok, tetapi penandaan final gagal. Buka halaman Iuran → Pembayaran tertunda, lalu pilih Lanjutkan untuk menyelesaikannya.`,
        );
      }

      await safeLogAudit(deps, actor, {
        entitas: "iuran",
        entitasId: draft.id,
        aksi: "create",
        field: "kuitansi",
        nilaiBaru: JSON.stringify({
          kuitansi: receiptNo,
          kk: {
            id: household.id,
            nomor: household.houseNo,
            nama: household.headName,
          },
          tanggal: draft.date,
          periode: periods.map((period) => periodShort(period.year, period.month)),
          nominal: amount,
          rincian: split,
        }),
      });

      return {
        receiptNo,
        householdId: draft.householdId,
        date: draft.date,
        periods,
        amount,
        split,
      };
    },
  );
}

async function verifyDuesWrites(
  deps: SheetServiceDeps,
  duesToWrite: readonly DuesRow[],
  expectedRows: ReadonlyArray<{
    tab: string;
    label: string;
    lastRow: number;
    expected: number;
  }>,
  receiptNo: string,
): Promise<string[]> {
  const problems: string[] = [];
  for (const expected of expectedRows) {
    const actual = await verifyBalance(deps, expected.tab, expected.lastRow);
    if (Math.abs(actual - expected.expected) > EPSILON) {
      problems.push(
        `${expected.label}: seharusnya ${expected.expected}, terbaca ${actual}`,
      );
    }
  }
  const written = await deps.dues.list({ fresh: true });
  const missing = duesToWrite.filter(
    (row) =>
      !written.some((item) => item.id === row.id && item.receiptNo === receiptNo),
  );
  if (missing.length > 0) {
    problems.push(`IURAN: ${missing.length} baris tidak terbaca kembali`);
  }
  return problems;
}

/** Pending payments a treasurer must finish or roll back. */
export async function listPendingDues(
  deps: SheetServiceDeps,
): Promise<DuesRecoveryState[]> {
  const markers = await deps.audit.listPendingDues({ fresh: true });
  if (markers.length === 0) return [];
  const dues = await presentDuesIds(deps);
  const states: DuesRecoveryState[] = [];
  for (const marker of markers) {
    const { payload } = marker;
    const written: Record<string, string> = {
      IURAN: `${payload.dues.filter((row) => dues.ids.has(row.id)).length}/${payload.dues.length}`,
    };
    let complete = true;
    for (const ledger of payload.ledgers) {
      const present = await presentLedgerIds(deps, ledger.tab);
      const found = ledger.values.filter((value) => present.ids.has(value.id)).length;
      written[ledger.tab] = `${found}/${ledger.values.length}`;
      if (found !== ledger.values.length) complete = false;
    }
    states.push({
      paymentId: marker.paymentId,
      receiptNo: payload.kuitansi,
      household: {
        id: payload.kk.id,
        houseNo: payload.kk.nomor,
        headName: payload.kk.nama,
      },
      date: payload.tanggal,
      periods: payload.periode,
      periodCodes: payload.dues.map((row) => periodCode(row.year, row.month)),
      amount: payload.nominal,
      split: payload.rincian,
      verified:
        complete &&
        written.IURAN === `${payload.dues.length}/${payload.dues.length}`,
      written,
    });
  }
  return states;
}

/**
 * Finish a pending payment: append only the rows that are missing, then verify
 * and finalize. Nothing is appended twice, and a verification mismatch stops
 * without writing (the treasurer then cancels or checks the sheet).
 */
export async function resumeDuesPayment(
  deps: SheetServiceDeps,
  actor: Actor,
  paymentId: string,
): Promise<DuesPaymentResult> {
  return withLock(
    deps,
    `${actor.email}:iuran:resume:${paymentId}`,
    async ({ renew }) => {
      const marker = await deps.audit.findDuesPayment(paymentId, { fresh: true });
      if (!marker) {
        throw new NotFoundError(
          "Pembayaran tertunda tidak ditemukan. Muat ulang halaman Iuran.",
        );
      }
      if (marker.status === "final") {
        throw new ValidationError(
          `Pembayaran ${marker.payload.kuitansi} sudah final; tidak ada yang perlu dilanjutkan.`,
        );
      }
      if (marker.status === "cancelled") {
        throw new ValidationError(
          `Pembayaran ${marker.payload.kuitansi} sudah dibatalkan; tidak ada yang perlu dilanjutkan.`,
        );
      }
      const { payload } = marker;

      const duesPresent = await presentDuesIds(deps);
      const duesIds = payload.dues.map((row) => row.id);
      const duesState = tabState(duesIds, duesPresent.ids);
      if (duesState === "partial") {
        throw new ValidationError(
          `Baris IURAN pembayaran ${payload.kuitansi} hanya sebagian tertulis, jadi tidak bisa dilanjutkan otomatis. Batalkan pembayaran ini lalu periksa tab IURAN.`,
        );
      }

      // Defence in depth for the receipt number: if rows of another payment
      // already carry this number, finishing would merge two receipts. Refuse
      // before writing anything; the marker stays so the treasurer can cancel.
      const claimedByOther = duesPresent.rows.filter(
        (row) =>
          row.receiptNo === payload.kuitansi && !duesIds.includes(row.id),
      );
      if (claimedByOther.length > 0) {
        throw new ValidationError(
          `Nomor kuitansi ${payload.kuitansi} sudah dipakai pembayaran lain di tab IURAN, jadi pembayaran tertunda ini tidak bisa dilanjutkan. Batalkan pembayaran ini lalu catat ulang dengan nomor baru; periksa tab IURAN bila perlu.`,
        );
      }

      const problems: string[] = [];
      const verifiedLedgers: Array<{
        tab: string;
        label: string;
        lastRow: number;
        expected: number;
      }> = [];

      for (const ledger of payload.ledgers) {
        const present = await presentLedgerIds(deps, ledger.tab);
        const state = tabState(
          ledger.values.map((value) => value.id),
          present.ids,
        );
        if (state === "partial") {
          throw new ValidationError(
            `Buku ${ledger.label} pembayaran ${payload.kuitansi} hanya sebagian tertulis, jadi tidak bisa dilanjutkan otomatis. Batalkan pembayaran ini lalu periksa buku tersebut.`,
          );
        }
        if (state === "missing") {
          const rows = await requireIntactLedger(deps, ledger.tab);
          const startRow = nextRowNumber(rows);
          const expected = computeNextBalance(
            bookBalance(rows),
            ledger.values.reduce((sum, value) => sum + value.amountIn, 0),
            0,
          );
          await renew();
          await deps.api.appendValues(
            ledger.tab,
            ledgerValuesFromPayload(startRow, ledger.values),
            { range: tabRange(ledger.tab, "A1") },
          );
          deps.ledgers.invalidate(ledger.tab);
          verifiedLedgers.push({
            tab: ledger.tab,
            label: ledger.label,
            lastRow: startRow + ledger.values.length - 1,
            expected,
          });
          continue;
        }
        // Complete already: verify it, never write it again.
        const indexes = ledger.values.map((value) =>
          present.rows.findIndex((row) => row.id === value.id),
        );
        const firstIndex = Math.min(...indexes);
        const lastIndex = Math.max(...indexes);
        const before = firstIndex > 0 ? present.rows[firstIndex - 1].balance : 0;
        const expected =
          before + ledger.values.reduce((sum, value) => sum + value.amountIn, 0);
        verifiedLedgers.push({
          tab: ledger.tab,
          label: ledger.label,
          lastRow: present.rows[lastIndex].rowNumber,
          expected,
        });
      }

      if (duesState === "missing") {
        await renew();
        await deps.dues.appendMany(
          payload.dues.map((row) => ({
            ...row,
            rowNumber: 0,
            recordedBy: payload.recordedBy,
          })),
        );
        deps.dues.invalidate();
      }

      const receiptNo = payload.kuitansi;
      await renew();
      problems.push(
        ...(await verifyDuesWrites(
          deps,
          payload.dues.map((row) => ({
            ...row,
            rowNumber: 0,
            recordedBy: payload.recordedBy,
          })),
          verifiedLedgers,
          receiptNo,
        )),
      );

      if (problems.length > 0) {
        await safeLogAudit(deps, actor, {
          entitas: "iuran",
          entitasId: paymentId,
          aksi: "failure",
          field: "saldo",
          nilaiLama: receiptNo,
          nilaiBaru: problems.join("; "),
        });
        throw new VerificationError(
          `Pembayaran ${receiptNo} belum cocok setelah dilanjutkan. Jangan simpan ulang; batalkan pembayaran tertunda atau periksa spreadsheet.`,
        );
      }

      await writeDuesMarker(deps, actor, paymentId, "iuran_final", payload);
      await logAudit(deps, actor, {
        entitas: "iuran",
        entitasId: paymentId,
        aksi: "create",
        field: "kuitansi",
        nilaiBaru: JSON.stringify({
          kuitansi: payload.kuitansi,
          kk: payload.kk,
          tanggal: payload.tanggal,
          periode: payload.periode,
          nominal: payload.nominal,
          rincian: payload.rincian,
          dipulihkan: true,
        }),
      });

      return {
        receiptNo,
        householdId: payload.kk.id,
        date: payload.tanggal,
        periods: payload.dues.map((row) => ({ year: row.year, month: row.month })),
        amount: payload.nominal,
        split: payload.rincian,
      };
    },
  );
}

/**
 * Roll a pending payment back: delete the rows it wrote (they must still be the
 * last rows of their tabs), record the cancellation, and free the periods.
 */
export async function cancelDuesPayment(
  deps: SheetServiceDeps,
  actor: Actor,
  paymentId: string,
): Promise<{ receiptNo: string; deleted: string[] }> {
  return withLock(
    deps,
    `${actor.email}:iuran:cancel:${paymentId}`,
    async () => {
      const marker = await deps.audit.findDuesPayment(paymentId, { fresh: true });
      if (!marker) {
        throw new NotFoundError(
          "Pembayaran tertunda tidak ditemukan. Muat ulang halaman Iuran.",
        );
      }
      if (marker.status === "final") {
        throw new ValidationError(
          `Pembayaran ${marker.payload.kuitansi} sudah final dan tidak bisa dibatalkan dari sini.`,
        );
      }
      if (marker.status === "cancelled") {
        throw new ValidationError(
          `Pembayaran ${marker.payload.kuitansi} sudah dibatalkan.`,
        );
      }
      const { payload } = marker;

      const meta = await deps.api.getSpreadsheet();
      const requests: unknown[] = [];
      const deleted: string[] = [];
      const dirtyTabs = new Set<string>();

      const planDeletion = (
        tab: string,
        ids: readonly string[],
        rows: readonly { id: string; rowNumber: number }[],
      ) => {
        const wanted = new Set(ids);
        const found = rows.filter((row) => wanted.has(row.id));
        if (found.length === 0) return;
        if (found.length !== ids.length) {
          throw new ValidationError(
            `Baris ${tab} pembayaran ${payload.kuitansi} hanya sebagian, jadi tidak bisa dibatalkan otomatis. Periksa spreadsheet.`,
          );
        }
        const last = rows[rows.length - 1];
        if (found[found.length - 1].rowNumber !== last.rowNumber) {
          throw new ValidationError(
            `Baris ${tab} pembayaran ${payload.kuitansi} bukan baris terakhir, jadi tidak bisa dibatalkan otomatis. Periksa spreadsheet.`,
          );
        }
        // The rows must be one unbroken block. A manual row typed between them
        // would otherwise be swallowed by the contiguous deleteDimension range
        // (C1, L) and lost without an AUDIT value.
        const firstRow = found[0].rowNumber;
        const lastRow = found[found.length - 1].rowNumber;
        const inRange = rows.filter(
          (row) => row.rowNumber >= firstRow && row.rowNumber <= lastRow,
        );
        if (
          inRange.length !== ids.length ||
          inRange.some((row) => !wanted.has(row.id))
        ) {
          throw new ValidationError(
            `Ada baris lain di antara baris ${tab} pembayaran ${payload.kuitansi} (kemungkinan entri manual). Pembatalan otomatis dibatalkan agar baris itu tidak ikut terhapus. Periksa dan rapikan baris ${tab} di spreadsheet lebih dulu.`,
          );
        }
        const sheet = meta.sheets.find((item) => item.title === tab);
        if (!sheet) throw new NotFoundError(`Tab ${tab} tidak ditemukan.`);
        requests.push({
          deleteDimension: {
            range: {
              sheetId: sheet.sheetId,
              dimension: "ROWS",
              startIndex: firstRow - 1,
              endIndex: lastRow,
            },
          },
        });
        dirtyTabs.add(tab);
        deleted.push(...found.map((row) => row.id));
      };

      const duesPresent = await presentDuesIds(deps);
      planDeletion(
        "IURAN",
        payload.dues.map((row) => row.id),
        duesPresent.rows,
      );

      for (const ledger of payload.ledgers) {
        const present = await presentLedgerIds(deps, ledger.tab);
        planDeletion(
          ledger.tab,
          ledger.values.map((value) => value.id),
          present.rows,
        );
      }

      if (requests.length > 0) {
        // Deleting from the end keeps every other row number valid.
        requests.sort((a, b) => {
          const ra = a as { deleteDimension: { range: { startIndex: number } } };
          const rb = b as { deleteDimension: { range: { startIndex: number } } };
          return rb.deleteDimension.range.startIndex - ra.deleteDimension.range.startIndex;
        });
        await deps.api.batchUpdate(requests);
        for (const tab of dirtyTabs) {
          deps.ledgers.invalidate(tab);
        }
        deps.dues.invalidate();
      }

      await writeDuesMarker(deps, actor, paymentId, "iuran_batal", payload);
      await logAudit(deps, actor, {
        entitas: "iuran",
        entitasId: paymentId,
        aksi: "delete",
        field: "pemulihan",
        nilaiLama: JSON.stringify({
          kuitansi: payload.kuitansi,
          dihapus: deleted,
        }),
      });

      return { receiptNo: payload.kuitansi, deleted };
    },
  );
}

/** Raw IURAN rows — the pages derive receipts and paid periods from them. */
export async function listDuesRows(deps: SheetServiceDeps): Promise<DuesRow[]> {
  return deps.dues.list();
}

/** Receipts, newest first, optionally only one household's. */
export async function listReceipts(
  deps: SheetServiceDeps,
  householdId?: string,
): Promise<Receipt[]> {
  const [rows, households, rates] = await Promise.all([
    deps.dues.list(),
    deps.households.list(),
    deps.rates.list(),
  ]);
  return buildReceipts(rows, households, rates, householdId);
}

/** Reopen one receipt by its number, from the list or from a KK history. */
export async function getReceipt(
  deps: SheetServiceDeps,
  number: string,
): Promise<Receipt> {
  if (!isReceiptNumber(number)) {
    throw new NotFoundError("Kuitansi tidak ditemukan.");
  }
  const [rows, households, rates] = await Promise.all([
    deps.dues.list(),
    deps.households.list(),
    deps.rates.list(),
  ]);
  const receipt = buildReceipts(rows, households, rates).find(
    (item) => item.number === number,
  );
  if (!receipt) throw new NotFoundError("Kuitansi tidak ditemukan.");
  return receipt;
}

/**
 * Arrears list plus matrix (ADR 0011), derived from IURAN — never stored.
 */
export async function getArrears(
  deps: SheetServiceDeps,
  year?: number,
): Promise<ArrearsView> {
  const [households, rates, payments, configured] = await Promise.all([
    deps.households.list(),
    deps.rates.list(),
    deps.dues.list(),
    deps.settings.get(RECORDING_START_KEY),
  ]);
  const today = todayISO(clock(deps));
  // No configuration still needs a boundary: the first recorded per-KK payment
  // (or today) keeps the aggregate-only history out of arrears (PRD §5.4).
  const recordingStartsOn = resolveRecordingStart({
    configured,
    today,
  });
  return deriveArrears({
    households,
    rates,
    payments,
    today,
    year: year ?? Number(today.slice(0, 4)),
    recordingStartsOn,
  });
}

export interface PublicDuesPageData extends PublicDuesResult {
  today: string;
  currentYear: number;
  availableYears: number[];
  year: number;
}

/**
 * Data for Halaman Iuran Warga (ADR 0019–0025): active KK and their monthly
 * status only. Uses the same 60-second tab cache as the internal pages, and
 * never exposes payment amounts or receipts to the public page.
 */
export async function getPublicDues(
  deps: SheetServiceDeps,
  requestedYear?: string | number | null,
): Promise<PublicDuesPageData> {
  const [households, rates, payments, configured] = await Promise.all([
    deps.households.list(),
    deps.rates.list(),
    deps.dues.list(),
    deps.settings.get(RECORDING_START_KEY),
  ]);
  const today = todayISO(clock(deps));
  const currentYear = Number(today.slice(0, 4));
  const availableYears = publicDuesYears(payments, currentYear);
  const year = resolvePublicDuesYear(
    requestedYear,
    availableYears,
    currentYear,
  );
  const recordingStartsOn = resolveRecordingStart({ configured, today });
  const view = derivePublicDues({
    households,
    rates,
    payments,
    today,
    year,
    recordingStartsOn,
  });
  return { ...view, today, currentYear, availableYears, year };
}

/* -------------------------------------------------------------------------- */
/* Reports (ADR 0026–0038) — read-only, shared by the page and /laporan/pdf   */
/* -------------------------------------------------------------------------- */

export interface ReportPageData {
  query: ResolvedReportQuery;
  books: Book[];
  selectedBook: Book | null;
  /** Short note when an invalid range fell back to the default period. */
  notice: string | null;
  today: string;
  report: ReportData;
}

/**
 * One report for the selected tab, period and book. Reads only: no lock, no
 * append, no AUDIT row. The screen and the PDF route call this same function.
 */
export async function getReportData(
  deps: SheetServiceDeps,
  params: RawReportParams = {},
): Promise<ReportPageData> {
  const today = todayISO(clock(deps));
  const parsed = parseReportParams(params, today);
  const { period } = parsed.query;
  const books = await deps.books.list();
  const selectedBook = selectReportBook(books, parsed.query.bookId);
  const query: ResolvedReportQuery = {
    report: parsed.query.report,
    period,
    bookId: selectedBook?.id ?? null,
  };

  let report: ReportData;
  if (query.report === "buku-kas") {
    if (selectedBook) {
      const ledger = await deps.ledgers.read(selectedBook.tab);
      report = buildCashBookReport({
        book: selectedBook,
        period,
        rows: ledger.rows,
        broken: ledger.broken,
      });
    } else {
      report = buildCashBookReport({
        book: null,
        period,
        rows: [],
        broken: null,
      });
    }
  } else if (query.report === "rekap-iuran") {
    const [households, rates, duesRows, legacyRows, configured] =
      await Promise.all([
        deps.households.list(),
        deps.rates.list(),
        deps.dues.list(),
        deps.legacyRecaps.list(),
        deps.settings.get(RECORDING_START_KEY),
      ]);
    const recordingStartsOn = resolveRecordingStart({ configured, today });
    report = buildMonthlyRecapReport({
      period,
      legacyRows,
      duesRows,
      rates,
      activeHouseholds: households.filter((household) => household.active)
        .length,
      recordingStartsOn,
    });
  } else if (query.report === "tunggakan") {
    const year = arrearsReportYear(period);
    const arrears = await getArrears(deps, year);
    const entries = arrears.entries;
    const reportData: ArrearsReport = {
      kind: "tunggakan",
      period,
      year,
      entries,
      totalArrears: entries.reduce((sum, entry) => sum + entry.total, 0),
      unpaidCount: entries.reduce(
        (sum, entry) => sum + entry.unpaid.length,
        0,
      ),
      missingRates: arrears.missingRates,
      recordingStartsOn: arrears.recordingStartsOn,
      today,
    };
    report = reportData;
  } else {
    const ledgers = await Promise.all(
      books.map(async (book) => {
        const ledger = await deps.ledgers.read(book.tab);
        return { book, rows: ledger.rows, broken: ledger.broken };
      }),
    );
    report = buildConsolidationReport({ period, books: ledgers });
  }

  return {
    query,
    books,
    selectedBook,
    notice: parsed.notice,
    today,
    report,
  };
}

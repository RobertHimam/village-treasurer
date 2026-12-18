import { createHash, generateKeyPairSync } from "node:crypto";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createSheetsApi, type SheetsApi } from "@/lib/sheets/api";
import { createTokenProvider } from "@/lib/sheets/auth";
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
import { FakeSpreadsheet, type FakeSpreadsheetSeed } from "./fake-sheets";

export const server = setupServer();

export const BOOK_RT = "b0000000-0000-4000-8000-000000000001";
export const BOOK_DANSOS = "b0000000-0000-4000-8000-000000000002";
export const BOOK_17 = "b0000000-0000-4000-8000-000000000003";

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

export const TEST_TODAY = "2026-12-02";

const LEDGER_HEADER = [
  "Tanggal",
  "Nama Kegiatan",
  "Pemasukan",
  "Pengeluaran",
  "Saldo",
  "ID",
];

export function seedSpreadsheet(): FakeSpreadsheetSeed {
  return {
    "KAS RT": {
      sheetId: 10,
      rows: [
        LEDGER_HEADER,
        ["01/01/2026", "Pindahan Bulan Desember 2025", 7246800, 0, 7246800, ""],
        ["05/01/2026", "Kas bulan Januari", 5187000, 0, 12433800, ""],
      ],
    },
    "KAS DANSOS": {
      sheetId: 11,
      rows: [
        LEDGER_HEADER,
        ["01/01/2026", "Pindahan Bulan Desember 2025", 10568000, 0, 10568000, ""],
      ],
    },
    "KAS 17 AGUSTUS": {
      sheetId: 12,
      rows: [
        LEDGER_HEADER,
        ["01/01/2026", "Saldo Awal", 1242000, 0, 1242000, ""],
      ],
    },
    BUKU: {
      sheetId: 13,
      rows: [
        ["ID", "Nama", "Tab", "Deskripsi", "Aktif"],
        [BOOK_RT, "Kas RT", "KAS RT", "Kas operasional", "TRUE"],
        [BOOK_DANSOS, "Kas DANSOS", "KAS DANSOS", "Dana sosial", "TRUE"],
        [BOOK_17, "Kas 17-an", "KAS 17 AGUSTUS", "Kas 17 Agustus", "TRUE"],
      ],
    },
    KK: {
      sheetId: 14,
      rows: [["ID", "Nomor Rumah", "Nama Kepala Keluarga", "Aktif", "Tanggal Mulai"]],
    },
    TARIF: {
      sheetId: 15,
      rows: [["ID", "Tahun", "Berlaku Dari", "Total", "Kas RT", "DANSOS", "17-an"]],
    },
    IURAN: {
      sheetId: 16,
      rows: [
        [
          "ID",
          "No Kuitansi",
          "KK ID",
          "Tanggal Bayar",
          "Periode Tahun",
          "Periode Bulan",
          "Nominal",
          "Tarif ID",
          "Dicatat Oleh",
        ],
      ],
    },
    BEBAN: {
      sheetId: 17,
      rows: [["ID", "Nama", "Buku ID", "Tipe", "Nominal", "Aktif"]],
    },
    BEBAN_BULAN: {
      sheetId: 18,
      rows: [
        ["ID", "Beban ID", "Tahun", "Bulan", "Nominal", "Status", "Transaksi ID"],
      ],
    },
    PENGATURAN: {
      sheetId: 19,
      rows: [
        ["Kunci", "Nilai"],
        // Per-KK records start 1 Jan 2026 in tests, so the whole year counts.
        ["mulai_catat_per_kk", "2026-01-01"],
      ],
    },
    AUDIT: {
      sheetId: 20,
      rows: [
        [
          "Waktu",
          "Pengguna",
          "Entitas",
          "Entitas ID",
          "Aksi",
          "Field",
          "Nilai Lama",
          "Nilai Baru",
        ],
      ],
    },
    REKAP_LEGACY: {
      sheetId: 21,
      rows: [["Tahun", "Bulan", "Jumlah KK Bayar", "Total", "Kas RT", "DANSOS", "17-an"]],
    },
  };
}

export interface TestHarness {
  fake: FakeSpreadsheet;
  deps: SheetServiceDeps;
  timeline: string[];
  cache: SheetCache;
  setNow: (iso: string) => void;
  lock: WriteLock;
}

export function registerFakeSpreadsheet(fake: FakeSpreadsheet): void {
  server.use(
    http.post("https://oauth2.googleapis.com/token", () =>
      HttpResponse.json({ access_token: "test-token", expires_in: 3600 }),
    ),
    http.all("https://sheets.googleapis.com/*", ({ request }) =>
      fake.respond(request),
    ),
  );
}

function tracingApi(api: SheetsApi, timeline: string[]): SheetsApi {
  return {
    getSpreadsheet: () => {
      timeline.push("api:getSpreadsheet");
      return api.getSpreadsheet();
    },
    getValues: (range) => {
      timeline.push(`api:getValues:${range}`);
      return api.getValues(range);
    },
    appendValues: (tab, values, options) => {
      timeline.push(`api:append:${tab}`);
      return api.appendValues(tab, values, options);
    },
    updateValues: (range, values) => {
      timeline.push(`api:update:${range}`);
      return api.updateValues(range, values);
    },
    clearValues: (range) => {
      timeline.push(`api:clear:${range}`);
      return api.clearValues(range);
    },
    batchUpdate: (requests) => {
      timeline.push("api:batchUpdate");
      return api.batchUpdate(requests);
    },
  };
}

export function createHarness(
  fake: FakeSpreadsheet = new FakeSpreadsheet(seedSpreadsheet()),
): TestHarness {
  registerFakeSpreadsheet(fake);
  const timeline: string[] = [];
  let nowMs = Date.parse(`${TEST_TODAY}T03:00:00.000Z`);

  const tokens = createTokenProvider({
    clientEmail: "test@example.com",
    privateKey,
  });
  const rawApi = createSheetsApi({
    spreadsheetId: fake.spreadsheetId,
    tokens,
  });
  const api = tracingApi(rawApi, timeline);
  const cache = new SheetCache(60_000, () => nowMs);
  const lock = createMemoryLock({
    onAcquire: (holder) => timeline.push(`lock:acquire:${holder}`),
    onRelease: (holder) => timeline.push(`lock:release:${holder}`),
  });

  const deps: SheetServiceDeps = {
    api,
    cache,
    lock,
    ledgers: createLedgerRepository(api, cache),
    books: createBookRepository(api, cache),
    households: createHouseholdRepository(api, cache),
    rates: createRateRepository(api, cache),
    dues: createDuesRepository(api, cache),
    audit: createAuditRepository(api, cache),
    settings: createSettingsRepository(api, cache),
    legacyRecaps: createLegacyRecapRepository(api, cache),
    now: () => new Date(nowMs),
  };

  return {
    fake,
    deps,
    timeline,
    cache,
    lock,
    setNow: (iso: string) => {
      nowMs = Date.parse(`${iso}T03:00:00.000Z`);
    },
  };
}

export const ACTOR = { email: "bendahara@example.com", role: "bendahara" as const };

export function newId(): string {
  return crypto.randomUUID();
}

/**
 * A deterministic, valid uuid for fixture row IDs. The service rejects any ID
 * that is not a uuid (N1), so fixtures cannot use readable labels directly.
 */
export function testId(label: string): string {
  const hex = createHash("sha1").update(label).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function auditRows(fake: FakeSpreadsheet): string[][] {
  return (fake.sheets.get("AUDIT")?.rows ?? []).slice(1) as string[][];
}

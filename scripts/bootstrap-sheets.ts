/**
 * Bootstrap the spreadsheet tabs (ADR 0015).
 *
 * Dry-run by default: prints what would change and touches nothing.
 *
 *   npm run bootstrap:sheets                       # dry run, normal bootstrap
 *   npm run bootstrap:sheets -- --apply            # create missing tabs/headers
 *   npm run bootstrap:sheets -- --migrate-scan     # dry run of the Saldo fix
 *   npm run bootstrap:sheets -- --migrate-scan --apply
 *   npm run bootstrap:sheets -- --apply --recording-start=2026-07-01
 *                                                 # per-KK records start on that date
 *
 * Rules:
 *  - Missing tabs are created with the exact ADR 0015 headers.
 *  - An empty BUKU tab gets the three default books; an empty TARIF tab gets
 *    the default 2026 rate (65.000 = 57.000 + 5.000 + 3.000).
 *  - PENGATURAN gets `mulai_catat_per_kk` once: the per-KK reporting boundary
 *    from PRD §5.4 (default today, override with --recording-start). An existing
 *    row is never overwritten.
 *  - Ledger tabs keep A..E untouched; only F1 ("ID") is added when empty.
 *  - Never inserts a column in the middle and never rewrites old rows.
 *  - An array formula in the Saldo column stops the run with a clear message;
 *    `--migrate-scan` replaces it with static per-row values first (B1).
 *  - A migration interrupted after clearing the column is detected and can be
 *    finished by the same command.
 */
import { createSheetsApi } from "../lib/sheets/api";
import { createTokenProvider } from "../lib/sheets/auth";
import {
  migrateSaldoColumn,
  migrationExitCode,
  scanSaldoColumn,
} from "../lib/sheets/migrate";
import { isValidISODate, todayISO } from "../lib/domain/date";
import { columnLetter, tabRange } from "../lib/sheets/range";
import { readTable } from "../lib/sheets/repositories";
import {
  DEFAULT_BOOKS,
  DEFAULT_RATES,
  LEDGER_HEADERS,
  LEDGER_TABS,
  SUPPORTING_TABS,
  SUPPORTING_TAB_NAMES,
} from "../lib/sheets/tabs";
import { requireGoogleConfig } from "../lib/server/env";

interface PlannedAction {
  kind:
    | "create-tab"
    | "set-header"
    | "seed-books"
    | "seed-rates"
    | "seed-settings"
    | "hide-id";
  tab: string;
  detail: string;
}

const args = new Set(process.argv.slice(2));
const APPLY = args.has("--apply");
const MIGRATE = args.has("--migrate-scan");
const FORCE = args.has("--force");

function printHeader(title: string) {
  console.log(`\n=== ${title} ===`);
}

async function main() {
  const config = requireGoogleConfig();
  const tokens = createTokenProvider({
    clientEmail: config.serviceAccountEmail,
    privateKey: config.privateKey,
  });
  const api = createSheetsApi({
    spreadsheetId: config.spreadsheetId,
    tokens,
  });

  const meta = await api.getSpreadsheet();
  const existing = new Set(meta.sheets.map((sheet) => sheet.title));
  console.log(`Spreadsheet: ${meta.title}`);
  console.log(`Tab sekarang: ${[...existing].join(", ") || "(kosong)"}`);
  console.log(
    APPLY
      ? "Mode: APPLY (menulis)"
      : "Mode: DRY RUN (tidak menulis)",
  );

  /* ---------------------------------------------------------------------- */
  /* 1. Saldo column: detect the SCAN/array formula, optionally migrate it   */
  /* ---------------------------------------------------------------------- */

  const ledgerTabsPresent = LEDGER_TABS.filter((tab) => existing.has(tab));
  const scans = new Map<string, Awaited<ReturnType<typeof scanSaldoColumn>>>();
  for (const tab of ledgerTabsPresent) {
    scans.set(tab, await scanSaldoColumn(api, tab));
  }
  const needingMigration = [...scans.entries()].filter(
    ([, scan]) => scan.state.spanning || scan.state.interrupted,
  );

  if (MIGRATE) {
    printHeader("Migrasi kolom Saldo");
    if (needingMigration.length === 0) {
      console.log(
        "Kolom Saldo sudah berisi nilai statis. Tidak ada yang perlu dimigrasi.",
      );
      return;
    }
    const results: Array<{ ok: boolean }> = [];
    for (const [tab, scan] of needingMigration) {
      console.log(
        `\n${tab}: ${
          scan.state.spanning
            ? "formula array terdeteksi"
            : `migrasi sebelumnya terputus (${scan.state.missingRows.length} baris belum punya saldo)`
        }`,
      );
      const result = await migrateSaldoColumn(api, tab, {
        apply: APPLY,
        force: FORCE,
        log: (line) => console.log(line),
      });
      results.push(result);
    }
    const allOk = migrationExitCode(results) === 0;
    if (!APPLY) {
      console.log(
        "\nDry run migrasi selesai. Jalankan dengan --migrate-scan --apply untuk menulis.",
      );
    } else if (allOk) {
      console.log(
        "\nMigrasi selesai. Baris baru akan memakai rumus =E{baris-1}+C{baris}-D{baris}.",
      );
    } else {
      console.error("\nMigrasi tidak selesai. Periksa pesan di atas.");
    }
    // A mismatch in dry-run is a failure, not a success (item 4).
    process.exitCode = migrationExitCode(results);
    return;
  }

  if (needingMigration.length > 0) {
    printHeader("BERHENTI: kolom Saldo belum siap");
    for (const [tab, scan] of needingMigration) {
      console.error(
        scan.state.spanning
          ? `- ${tab}: formula array masih ada di kolom Saldo.`
          : `- ${tab}: migrasi sebelumnya terputus; ${scan.state.missingRows.length} baris belum punya saldo.`,
      );
    }
    console.error(
      [
        "",
        "ADR 0015 melarang formula array di kolom Saldo karena memblokir penambahan baris.",
        "Jalankan migrasi sekali jalan lebih dulu:",
        "  npm run bootstrap:sheets -- --migrate-scan          (dry run)",
        "  npm run bootstrap:sheets -- --migrate-scan --apply  (menulis)",
        "",
        "Tidak ada perubahan yang ditulis.",
      ].join("\n"),
    );
    process.exitCode = 1;
    return;
  }

  /* ---------------------------------------------------------------------- */
  /* 2. Tabs and headers                                                     */
  /* ---------------------------------------------------------------------- */

  printHeader("Rencana tab");
  const actions: PlannedAction[] = [];

  for (const tab of SUPPORTING_TAB_NAMES) {
    if (!existing.has(tab)) {
      actions.push({
        kind: "create-tab",
        tab,
        detail: `header: ${SUPPORTING_TABS[tab].join(" | ")}`,
      });
    }
  }

  for (const tab of LEDGER_TABS) {
    if (!existing.has(tab)) {
      actions.push({
        kind: "create-tab",
        tab,
        detail: `ledger baru, header: ${LEDGER_HEADERS.join(" | ")}`,
      });
      actions.push({ kind: "hide-id", tab, detail: "kolom F (ID) disembunyikan" });
      continue;
    }
    const values = await api.getValues(tabRange(tab, "F1"));
    const current = String(values[0]?.[0] ?? "").trim();
    if (!current) {
      actions.push({ kind: "set-header", tab, detail: "F1 <- ID" });
      actions.push({ kind: "hide-id", tab, detail: "kolom F (ID) disembunyikan" });
    } else if (current !== "ID") {
      console.warn(
        `PERINGATAN: ${tab}!F1 sudah berisi "${current}", bukan "ID". Tidak diubah.`,
      );
    }
  }

  const bookTabWillExist =
    existing.has("BUKU") ||
    actions.some((action) => action.kind === "create-tab" && action.tab === "BUKU");
  if (bookTabWillExist) {
    const rows = existing.has("BUKU")
      ? await readTable(api, "BUKU", SUPPORTING_TABS.BUKU.length)
      : [];
    if (rows.length === 0) {
      actions.push({
        kind: "seed-books",
        tab: "BUKU",
        detail: DEFAULT_BOOKS.map((book) => book.name).join(", "),
      });
    }
  }

  const rateTabWillExist =
    existing.has("TARIF") ||
    actions.some(
      (action) => action.kind === "create-tab" && action.tab === "TARIF",
    );
  if (rateTabWillExist) {
    const rows = existing.has("TARIF")
      ? await readTable(api, "TARIF", SUPPORTING_TABS.TARIF.length)
      : [];
    if (rows.length === 0) {
      actions.push({
        kind: "seed-rates",
        tab: "TARIF",
        detail: DEFAULT_RATES.map(
          (rate) => `${rate.year} sejak ${rate.effectiveFrom}: ${rate.total}`,
        ).join(", "),
      });
    }
  }

  /**
   * Per-KK reporting boundary (PRD §5.4). Seeded once, defaulting to the day
   * the app is set up; `--recording-start=YYYY-MM-DD` records a different
   * go-live date. Without the key the app falls back to "this month", so
   * arrears never bill the aggregate-only history.
   */
  const recordingFlag = [...args]
    .find((arg) => arg.startsWith("--recording-start="))
    ?.slice("--recording-start=".length);
  // todayISO() is WIB, not UTC: at 00:00–06:59 WIB the UTC date is still the
  // previous day, which would silently shift the boundary a month early (P3).
  const recordingStart = recordingFlag ?? todayISO();
  const settingsTabWillExist =
    existing.has("PENGATURAN") ||
    actions.some(
      (action) => action.kind === "create-tab" && action.tab === "PENGATURAN",
    );
  if (settingsTabWillExist) {
    if (!isValidISODate(recordingStart)) {
      console.error(
        `--recording-start harus tanggal ISO yang valid (YYYY-MM-DD), bukan "${recordingStart}".`,
      );
      process.exitCode = 1;
      return;
    }
    const recordingYear = Number(recordingStart.slice(0, 4));
    if (recordingYear < 2000 || recordingYear > 2100) {
      console.error(
        `--recording-start harus berada di tahun 2000–2100, bukan "${recordingStart}".`,
      );
      process.exitCode = 1;
      return;
    }
    const rows = existing.has("PENGATURAN")
      ? await readTable(api, "PENGATURAN", SUPPORTING_TABS.PENGATURAN.length)
      : [];
    const hasKey = rows.some(
      ({ cells }) => String(cells[0] ?? "").trim() === "mulai_catat_per_kk",
    );
    if (!hasKey) {
      actions.push({
        kind: "seed-settings",
        tab: "PENGATURAN",
        detail: `mulai_catat_per_kk <- ${recordingStart}`,
      });
    }
  }

  if (actions.length === 0) {
    console.log("Tidak ada yang perlu diubah. Skema sudah sesuai ADR 0015.");
    return;
  }

  actions.forEach((action) => {
    console.log(`  - [${action.kind}] ${action.tab}: ${action.detail}`);
  });

  if (!APPLY) {
    console.log("\nDry run selesai. Jalankan dengan --apply untuk menulis.");
    return;
  }

  const missing = actions.filter((action) => action.kind === "create-tab");
  if (missing.length > 0) {
    await api.batchUpdate(
      missing.map((action) => ({
        addSheet: { properties: { title: action.tab } },
      })),
    );
    console.log(`\nDibuat ${missing.length} tab baru.`);
  }

  for (const action of missing) {
    const headers = (LEDGER_TABS as readonly string[]).includes(action.tab)
      ? [...LEDGER_HEADERS]
      : [...SUPPORTING_TABS[action.tab as keyof typeof SUPPORTING_TABS]];
    await api.updateValues(
      tabRange(action.tab, `A1:${columnLetter(headers.length - 1)}1`),
      [headers],
    );
    console.log(`Header ditulis: ${action.tab}`);
  }

  for (const action of actions.filter((item) => item.kind === "set-header")) {
    await api.updateValues(tabRange(action.tab, "F1"), [["ID"]]);
    console.log(`Header ID ditambahkan: ${action.tab}!F1`);
  }

  for (const action of actions.filter((item) => item.kind === "seed-rates")) {
    await api.appendValues(
      action.tab,
      DEFAULT_RATES.map((rate) => [
        crypto.randomUUID(),
        rate.year,
        rate.effectiveFrom,
        rate.total,
        rate.kasRt,
        rate.dansos,
        rate.seventeen,
      ]),
    );
    console.log(`Tarif awal ditambahkan ke ${action.tab}.`);
  }

  for (const action of actions.filter((item) => item.kind === "seed-settings")) {
    await api.appendValues(action.tab, [["mulai_catat_per_kk", recordingStart]], {
      range: tabRange(action.tab, "A1"),
    });
    console.log(
      `Batas pencatatan per KK disimpan di ${action.tab}: ${recordingStart}.`,
    );
  }

  const hideTabs = actions
    .filter((action) => action.kind === "hide-id")
    .map((action) => action.tab);
  if (hideTabs.length > 0) {
    const freshMeta = await api.getSpreadsheet();
    const requests = hideTabs.flatMap((tab) => {
      const sheet = freshMeta.sheets.find((item) => item.title === tab);
      if (!sheet) return [];
      return [
        {
          updateDimensionProperties: {
            range: {
              sheetId: sheet.sheetId,
              dimension: "COLUMNS",
              startIndex: 5,
              endIndex: 6,
            },
            properties: { hiddenByUser: true },
            fields: "hiddenByUser",
          },
        },
      ];
    });
    if (requests.length > 0) {
      await api.batchUpdate(requests);
      console.log(`Kolom ID disembunyikan di: ${hideTabs.join(", ")}`);
    }
  }

  if (actions.some((action) => action.kind === "seed-books")) {
    await api.appendValues(
      "BUKU",
      DEFAULT_BOOKS.map((book) => [
        crypto.randomUUID(),
        book.name,
        book.tab,
        book.description,
        "TRUE",
      ]),
    );
    console.log("Tiga buku default ditambahkan ke BUKU.");
  }

  console.log("\nSelesai. Baris lama tidak diubah.");
}

main().catch((error) => {
  console.error("GAGAL:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

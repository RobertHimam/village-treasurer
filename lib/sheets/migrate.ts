/**
 * One-off migration of the Saldo column (B1, Cacat 1, Cacat 2).
 *
 * The real ledger tabs carry an array formula (SCAN) anchored in the Saldo
 * column, which blocks row appends. This module replaces it with static
 * per-row values, keeping every balance on its real row number, and can finish
 * a migration that was interrupted after the column was cleared.
 */
import "server-only";
import { cellToNumber, findRowGap, parseLedgerRows } from "@/lib/domain/ledger";
import type { LedgerRow } from "@/lib/domain/types";
import type { SheetsApi } from "./api";
import {
  buildDenseBalanceColumn,
  computeStaticBalances,
  detectSaldoState,
  summarizeBalanceMigration,
  type SaldoColumnState,
} from "./bootstrap";
import { tabRange } from "./range";

export interface SaldoScan {
  rows: LedgerRow[];
  state: SaldoColumnState;
  lastRow: number;
}

export async function scanSaldoColumn(
  api: SheetsApi,
  tab: string,
): Promise<SaldoScan> {
  const values = await api.getValues(tabRange(tab, "A2:F"));
  const rows = parseLedgerRows(values);
  const lastRow = rows.length ? rows[rows.length - 1].rowNumber : 1;
  const headerFormulas = await api.getValues(tabRange(tab, "E1:E3"), {
    valueRenderOption: "FORMULA",
  });
  const balanceValues =
    rows.length > 0
      ? await api.getValues(tabRange(tab, `E2:E${lastRow}`))
      : [];

  return {
    rows,
    lastRow,
    state: detectSaldoState({
      headerFormulas,
      dataRowNumbers: rows.map((row) => row.rowNumber),
      balanceValues,
    }),
  };
}

export type MigrateStatus =
  | "clean"
  | "mismatch"
  | "planned"
  | "migrated"
  | "verify-failed";

export interface MigrateResult {
  ok: boolean;
  status: MigrateStatus;
  rows: number;
  beforeLast: number | null;
  afterLast: number | null;
  missingRows: number[];
  gap: number | null;
}

/** A migration that found a mismatch (even in dry-run) is a failure. */
export function migrationExitCode(results: readonly { ok: boolean }[]): number {
  return results.every((result) => result.ok) ? 0 : 1;
}

export interface MigrateOptions {
  apply: boolean;
  force?: boolean;
  log?: (line: string) => void;
}

/**
 * Recompute the Saldo column from Pemasukan/Pengeluaran and, with `apply`,
 * write the values as static numbers.
 *
 * Order of operations:
 *  1. try to write the static values (nothing is cleared first, so an
 *     interrupted run always leaves the figures recomputable);
 *  2. only if Sheets rejects the write because an array formula owns the
 *     column, clear the column, restore the header, then write (two phases);
 *  3. verify every written row by its real row number;
 *  4. remove any leftover formula below the last data row.
 */
export async function migrateSaldoColumn(
  api: SheetsApi,
  tab: string,
  options: MigrateOptions,
): Promise<MigrateResult> {
  const log = options.log ?? (() => {});
  const { rows, state, lastRow } = await scanSaldoColumn(api, tab);

  if (rows.length === 0) {
    log(`  ${tab}: tidak ada baris data.`);
    return {
      ok: true,
      status: "clean",
      rows: 0,
      beforeLast: null,
      afterLast: null,
      missingRows: [],
      gap: null,
    };
  }

  const before = rows.map((row) => row.balance);
  const after = computeStaticBalances(rows);
  const summary = summarizeBalanceMigration(before, after);
  const gap = findRowGap(rows);

  log(
    `  ${tab}: ${summary.rows} baris, saldo akhir sebelum ${summary.beforeLast ?? "-"}, sesudah ${summary.afterLast ?? "-"}`,
  );
  if (gap !== null) {
    log(
      `  Catatan: ada baris kosong mulai baris ${gap}. Posisi saldo dipertahankan; rapikan baris kosong sebelum mencatat transaksi baru.`,
    );
  }
  if (state.interrupted) {
    log(
      `  Migrasi sebelumnya terputus: ${state.missingRows.length} baris belum punya saldo.`,
    );
  }

  // An interrupted migration has no trustworthy "before": the column is empty
  // by definition, so the values are rebuilt from Pemasukan/Pengeluaran.
  if (!summary.matches && state.interrupted) {
    log(
      "  Kolom saldo kosong karena migrasi terputus; saldo dihitung ulang dari Pemasukan/Pengeluaran.",
    );
  } else if (!summary.matches) {
    log(
      `  PERINGATAN: hasil hitung berbeda dari isi sheet (baris ${summary.firstMismatchRow}). Migrasi tidak dijalankan agar angka tidak berubah.`,
    );
    if (!options.force) {
      return {
        ok: false,
        status: "mismatch",
        rows: summary.rows,
        beforeLast: summary.beforeLast,
        afterLast: summary.afterLast,
        missingRows: state.missingRows,
        gap,
      };
    }
    log("  --force dipakai: melanjutkan meski angkanya berbeda.");
  }

  if (!options.apply) {
    log(
      `  Rencana: tulis ${rows.length} saldo statis di baris ${rows.map((row) => row.rowNumber).join(", ")}.`,
    );
    return {
      ok: true,
      status: "planned",
      rows: summary.rows,
      beforeLast: summary.beforeLast,
      afterLast: summary.afterLast,
      missingRows: state.missingRows,
      gap,
    };
  }

  const dense = buildDenseBalanceColumn(rows, after);
  const values = dense.map((value) => [value]);

  try {
    await api.updateValues(tabRange(tab, `E2:E${lastRow}`), values, {
      valueInputOption: "RAW",
    });
  } catch {
    log(
      "  Penulisan langsung ditolak karena formula array masih memiliki kolom. Langkah dua tahap: hapus dulu, lalu tulis saldo statis.",
    );
    await api.clearValues(tabRange(tab, "E1:E"));
    await api.updateValues(tabRange(tab, "E1"), [["Saldo"]], {
      valueInputOption: "RAW",
    });
    await api.updateValues(tabRange(tab, `E2:E${lastRow}`), values, {
      valueInputOption: "RAW",
    });
  }

  // The header must read "Saldo", never a formula.
  const header = await api.getValues(tabRange(tab, "E1"));
  if (String(header[0]?.[0] ?? "").trim() !== "Saldo") {
    await api.updateValues(tabRange(tab, "E1"), [["Saldo"]], {
      valueInputOption: "RAW",
    });
  }

  // Verify by real row number, not by array index.
  const readBack = await api.getValues(tabRange(tab, `E2:E${lastRow}`));
  for (let index = 0; index < rows.length; index += 1) {
    const rowNumber = rows[index].rowNumber;
    const raw = readBack[rowNumber - 2]?.[0];
    const expected = after[index];
    const blank = raw === "" || raw === null || raw === undefined;
    const matches = blank
      ? expected === 0
      : Math.abs(cellToNumber(raw) - expected) <= 0.005;
    if (!matches) {
      log(
        `  GAGAL memverifikasi ${tab}: baris ${rowNumber} tertulis ${String(raw)} , seharusnya ${expected}.`,
      );
      return {
        ok: false,
        status: "verify-failed",
        rows: summary.rows,
        beforeLast: summary.beforeLast,
        afterLast: summary.afterLast,
        missingRows: state.missingRows,
        gap,
      };
    }
  }

  // Remove any leftover formula below the last data row.
  if (state.spanning || state.interrupted) {
    await api.clearValues(tabRange(tab, `E${lastRow + 1}:E`));
  }

  log(
    `  ${tab}: ${after.length} saldo ditulis statis di baris ${rows.map((row) => row.rowNumber).join(", ")}.`,
  );
  return {
    ok: true,
    status: "migrated",
    rows: summary.rows,
    beforeLast: summary.beforeLast,
    afterLast: summary.afterLast,
    missingRows: state.missingRows,
    gap,
  };
}

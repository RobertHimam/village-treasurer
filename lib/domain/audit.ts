import { describeISODate } from "./date";
import { formatRupiah } from "./money";
import type { LedgerRow } from "./types";

export type AuditAction =
  | "create"
  | "edit"
  | "delete"
  | "transfer"
  | "transfer_pending"
  | "failure";

export interface AuditChange {
  field: string;
  oldValue: string;
  newValue: string;
}

export interface LedgerSnapshot {
  date: string;
  description: string;
  amountIn: number;
  amountOut: number;
}

/**
 * Old -> new diff for an edited ledger row. One entry per changed field; the
 * caller writes one AUDIT row per entry.
 */
export function diffLedgerRow(
  before: LedgerRow,
  after: LedgerSnapshot,
): AuditChange[] {
  const changes: AuditChange[] = [];
  const push = (field: string, oldValue: string, newValue: string) => {
    if (oldValue !== newValue) changes.push({ field, oldValue, newValue });
  };

  push("Tanggal", describeISODate(before.date), describeISODate(after.date));
  push("Nama Kegiatan", before.description, after.description);
  push("Pemasukan", formatRupiah(before.amountIn), formatRupiah(after.amountIn));
  push(
    "Pengeluaran",
    formatRupiah(before.amountOut),
    formatRupiah(after.amountOut),
  );

  return changes;
}

/** Human-readable one-line diff, used where a single summary is wanted. */
export function describeChanges(changes: readonly AuditChange[]): string {
  return changes
    .map((change) => `${change.field}: ${change.oldValue} -> ${change.newValue}`)
    .join("; ");
}

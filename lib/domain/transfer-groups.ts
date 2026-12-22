import type { LedgerRow } from "./types";

/**
 * Pure grouping for the Transfer page. Pairs come from the AUDIT transfer
 * status (groupId), never from guessing by date/description/amount: two
 * identical transfers stay two groups, and legacy rows without a status stay
 * single conservative groups instead of being paired speculatively.
 */
export interface TransferRowItem {
  book: string;
  row: LedgerRow;
}

export interface TransferStatusLike {
  groupId: string;
  otherBookName: string;
  deletable: boolean;
  complete: boolean;
}

export interface TransferGroup {
  key: string;
  date: string;
  description: string;
  rows: TransferRowItem[];
  /** AUDIT says both sides exist; false also covers legacy/unpaired rows. */
  complete: boolean;
  /** True when this row pair was found in AUDIT transfer records. */
  hasStatus: boolean;
}

export function transferUserDescription(description: string): string {
  const stripped = description.replace(
    /^Transfer\s+(?:ke|dari)\s+[^:]+:\s*/i,
    "",
  );
  return stripped || description;
}

function isIncomplete(group: TransferGroup): boolean {
  // AUDIT status is authoritative: a complete pair stays complete even while
  // one side sits in an inactive book or only one row is collected here.
  return !group.complete;
}

export function isTransferGroupIncomplete(group: TransferGroup): boolean {
  return isIncomplete(group);
}

export function groupTransfers(
  rows: readonly TransferRowItem[],
  statuses:
    | ReadonlyMap<string, TransferStatusLike>
    | Readonly<Record<string, TransferStatusLike>>,
): TransferGroup[] {
  const lookup = (id: string): TransferStatusLike | undefined =>
    statuses instanceof Map
      ? statuses.get(id)
      : (statuses as Readonly<Record<string, TransferStatusLike>>)[id];
  const groups: TransferGroup[] = [];
  const byKey = new Map<string, TransferGroup>();

  for (const item of rows) {
    const status = item.row.id ? lookup(item.row.id) : undefined;
    const key = status
      ? `audit:${status.groupId}`
      : `row:${item.book}:${item.row.rowNumber}:${item.row.id || "legacy"}`;
    let group = byKey.get(key);
    if (!group) {
      group = {
        key,
        date: item.row.date,
        description: transferUserDescription(item.row.description),
        rows: [],
        complete: status ? status.complete : false,
        hasStatus: Boolean(status),
      };
      byKey.set(key, group);
      groups.push(group);
    }
    group.rows.push(item);
  }

  for (const group of groups) {
    group.rows.sort((a, b) => {
      const aOut = a.row.amountOut > 0 ? 0 : 1;
      const bOut = b.row.amountOut > 0 ? 0 : 1;
      if (aOut !== bOut) return aOut - bOut;
      if (a.book !== b.book) return a.book.localeCompare(b.book);
      return a.row.rowNumber - b.row.rowNumber;
    });
  }

  return groups;
}

/**
 * Keep newest groups up to `maxRows` without cutting a pair in half: a group
 * (usually two rows) is always included whole, even if it pushes the list one
 * row past the cap.
 */
export function limitTransferGroups(
  groups: readonly TransferGroup[],
  maxRows = 20,
): TransferGroup[] {
  const selected: TransferGroup[] = [];
  let count = 0;
  for (const group of groups) {
    if (count >= maxRows) break;
    selected.push(group);
    count += group.rows.length;
  }
  return selected;
}

export function transferBadgeCounts(groups: readonly TransferGroup[]): {
  shown: number;
  expected: number;
} {
  const shown = groups.reduce((sum, group) => sum + group.rows.length, 0);
  const expected = groups.reduce(
    (sum, group) =>
      sum + (group.complete ? group.rows.length : Math.max(group.rows.length, 2)),
    0,
  );
  return { shown, expected };
}

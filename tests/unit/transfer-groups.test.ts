import { describe, expect, it } from "vitest";
import {
  groupTransfers,
  isTransferGroupIncomplete,
  limitTransferGroups,
  transferBadgeCounts,
  type TransferStatusLike,
} from "@/lib/domain/transfer-groups";
import type { LedgerRow } from "@/lib/domain/types";

function row(
  id: string,
  rowNumber: number,
  date: string,
  description: string,
  amountIn: number,
  amountOut: number,
): LedgerRow {
  return {
    id,
    rowNumber,
    date,
    description,
    amountIn,
    amountOut,
    balance: 0,
  };
}

function status(
  groupId: string,
  complete = true,
  otherBookName = "Kas DANSOS",
): TransferStatusLike {
  return { groupId, otherBookName, deletable: complete, complete };
}

describe("Transfer grouping from AUDIT transfer status", () => {
  it("keeps two identical transfers as two separate two-row groups", () => {
    const rows = [
      {
        book: "Kas RT",
        row: row("out-1", 10, "2026-12-02", "Transfer ke Kas DANSOS: Pinjaman", 0, 100_000),
      },
      {
        book: "Kas RT",
        row: row("out-2", 11, "2026-12-02", "Transfer ke Kas DANSOS: Pinjaman", 0, 100_000),
      },
      {
        book: "Kas DANSOS",
        row: row("in-1", 5, "2026-12-02", "Transfer dari Kas RT: Pinjaman", 100_000, 0),
      },
      {
        book: "Kas DANSOS",
        row: row("in-2", 6, "2026-12-02", "Transfer dari Kas RT: Pinjaman", 100_000, 0),
      },
    ];
    const statuses = new Map<string, TransferStatusLike>([
      ["out-1", status("group-1")],
      ["in-1", status("group-1")],
      ["out-2", status("group-2")],
      ["in-2", status("group-2")],
    ]);
    const groups = groupTransfers(rows, statuses);
    expect(groups).toHaveLength(2);
    expect(groups.map((group) => group.key)).toEqual([
      "audit:group-1",
      "audit:group-2",
    ]);
    for (const group of groups) {
      expect(group.rows).toHaveLength(2);
      expect(group.complete).toBe(true);
      expect(group.hasStatus).toBe(true);
      expect(isTransferGroupIncomplete(group)).toBe(false);
      // Outgoing row is shown before the incoming row.
      expect(group.rows[0].row.amountOut).toBe(100_000);
      expect(group.rows[1].row.amountIn).toBe(100_000);
      expect(group.description).toBe("Pinjaman");
    }
    expect(transferBadgeCounts(groups)).toEqual({ shown: 4, expected: 4 });
  });

  it("groups all rows before limiting, never cutting a pair at the boundary", () => {
    const rows = [
      { book: "Kas RT", row: row("out-1", 10, "2026-12-05", "Transfer ke Kas DANSOS: A", 0, 10_000) },
      { book: "Kas DANSOS", row: row("in-1", 5, "2026-12-05", "Transfer dari Kas RT: A", 10_000, 0) },
      { book: "Kas RT", row: row("out-2", 9, "2026-12-04", "Transfer ke Kas DANSOS: B", 0, 20_000) },
      { book: "Kas DANSOS", row: row("in-2", 4, "2026-12-04", "Transfer dari Kas RT: B", 20_000, 0) },
      { book: "Kas RT", row: row("out-3", 8, "2026-12-03", "Transfer ke Kas DANSOS: C", 0, 30_000) },
      { book: "Kas DANSOS", row: row("in-3", 3, "2026-12-03", "Transfer dari Kas RT: C", 30_000, 0) },
    ];
    const statuses = new Map<string, TransferStatusLike>([
      ["out-1", status("g1")],
      ["in-1", status("g1")],
      ["out-2", status("g2")],
      ["in-2", status("g2")],
      ["out-3", status("g3")],
      ["in-3", status("g3")],
    ]);
    const groups = groupTransfers(rows, statuses);
    const limited = limitTransferGroups(groups, 3);
    expect(limited).toHaveLength(2);
    expect(limited.map((group) => group.key)).toEqual(["audit:g1", "audit:g2"]);
    expect(limited.every((group) => group.rows.length === 2)).toBe(true);
    expect(transferBadgeCounts(limited)).toEqual({ shown: 4, expected: 4 });
  });

  it("includes a whole pair even when it pushes past the row cap", () => {
    const rows = [
      { book: "Kas RT", row: row("out-1", 10, "2026-12-09", "Transfer ke Kas DANSOS: A", 0, 10_000) },
      { book: "Kas RT", row: row("out-2", 9, "2026-12-08", "Transfer ke Kas DANSOS: B", 0, 20_000) },
      { book: "Kas DANSOS", row: row("in-2", 4, "2026-12-08", "Transfer dari Kas RT: B", 20_000, 0) },
      { book: "Kas DANSOS", row: row("in-1", 5, "2026-12-09", "Transfer dari Kas RT: A", 10_000, 0) },
    ];
    const statuses = new Map<string, TransferStatusLike>([
      ["out-1", status("g1")],
      ["in-1", status("g1")],
      ["out-2", status("g2")],
      ["in-2", status("g2")],
    ]);
    // First group in row order has rows at indexes 0 and 3; limiting to 1
    // still keeps both rows of that group.
    const groups = groupTransfers(rows, statuses);
    const limited = limitTransferGroups(groups, 1);
    expect(limited).toHaveLength(1);
    expect(limited[0].rows).toHaveLength(2);
    expect(limited[0].key).toBe("audit:g1");
    expect(transferBadgeCounts(limited)).toEqual({ shown: 2, expected: 2 });
  });

  it("marks an incomplete transfer and a single row group as incomplete", () => {
    const pending = [
      {
        book: "Kas RT",
        row: row("out-pending", 7, "2026-01-20", "Transfer ke Kas DANSOS: santunan warga", 0, 500_000),
      },
    ];
    const statuses = new Map<string, TransferStatusLike>([
      ["out-pending", status("g-pending", false)],
    ]);
    const groups = groupTransfers(pending, statuses);
    expect(groups).toHaveLength(1);
    expect(groups[0].complete).toBe(false);
    expect(isTransferGroupIncomplete(groups[0])).toBe(true);
    expect(transferBadgeCounts(groups)).toEqual({ shown: 1, expected: 2 });
  });

  it("keeps a complete pair complete even when only one side is collected (other book inactive)", () => {
    const rows = [
      {
        book: "Kas RT",
        row: row("out-1", 10, "2026-12-05", "Transfer ke Kas 17-an: Uji nonaktif", 0, 1_000),
      },
    ];
    const statuses = new Map<string, TransferStatusLike>([
      ["out-1", status("g1", true, "Kas 17-an")],
    ]);
    const groups = groupTransfers(rows, statuses);
    expect(groups).toHaveLength(1);
    expect(groups[0].complete).toBe(true);
    expect(groups[0].rows).toHaveLength(1);
    expect(isTransferGroupIncomplete(groups[0])).toBe(false);
    expect(transferBadgeCounts(groups)).toEqual({ shown: 1, expected: 1 });
  });

  it("lets status.complete win over rows.length for incomplete pairs", () => {
    const rows = [
      {
        book: "Kas RT",
        row: row("out-1", 10, "2026-12-05", "Transfer ke Kas DANSOS: X", 0, 1_000),
      },
      {
        book: "Kas DANSOS",
        row: row("in-1", 5, "2026-12-05", "Transfer dari Kas RT: X", 1_000, 0),
      },
    ];
    const incomplete = groupTransfers(
      rows,
      new Map([["out-1", status("g1", false)], ["in-1", status("g1", false)]]),
    );
    expect(incomplete[0].rows).toHaveLength(2);
    expect(incomplete[0].complete).toBe(false);
    expect(isTransferGroupIncomplete(incomplete[0])).toBe(true);
    expect(transferBadgeCounts(incomplete)).toEqual({ shown: 2, expected: 2 });

    const completeOneRow = groupTransfers(rows.slice(0, 1), new Map([
      ["out-1", status("g1", true)],
    ]));
    expect(completeOneRow[0].complete).toBe(true);
    expect(isTransferGroupIncomplete(completeOneRow[0])).toBe(false);
  });

  it("treats legacy rows without AUDIT status conservatively, never guessing pairs", () => {
    const rows = [
      {
        book: "Kas RT",
        row: row("legacy-1", 3, "2025-12-01", "Transfer ke Kas DANSOS: Lama", 0, 50_000),
      },
      {
        book: "Kas DANSOS",
        row: row("legacy-2", 2, "2025-12-01", "Transfer dari Kas RT: Lama", 50_000, 0),
      },
    ];
    const groups = groupTransfers(rows, new Map());
    expect(groups).toHaveLength(2);
    for (const group of groups) {
      expect(group.hasStatus).toBe(false);
      expect(group.rows).toHaveLength(1);
      expect(group.complete).toBe(false);
      expect(isTransferGroupIncomplete(group)).toBe(true);
    }
    expect(transferBadgeCounts(groups)).toEqual({ shown: 2, expected: 4 });
  });
});

"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { TransactionList } from "@/components/transactions/transaction-list";
import { useWriteResetSignal } from "@/components/shell/write-panel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { LedgerRow } from "@/lib/domain/types";
import type { TransferStatus } from "@/lib/sheets/service";

type Direction = "all" | "in" | "out";

/**
 * Toolbar + list for one book: search and direction filter sit above the list.
 */
export function TransactionBrowser({
  rows,
  bookId,
  today,
  canWrite,
  transfers,
}: {
  rows: LedgerRow[];
  bookId: string;
  today: string;
  canWrite: boolean;
  transfers: Record<string, TransferStatus>;
}) {
  const resetSignal = useWriteResetSignal();
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState<Direction>("all");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (needle && !row.description.toLowerCase().includes(needle)) {
        return false;
      }
      if (direction === "in" && row.amountIn <= 0) return false;
      if (direction === "out" && row.amountOut <= 0) return false;
      return true;
    });
  }, [rows, query, direction]);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1">
          <Label htmlFor="tx-search" className="sr-only">
            Cari keterangan
          </Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="tx-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari keterangan"
              className="pl-9"
            />
          </div>
        </div>
        <div className="space-y-1 sm:w-44">
          <Label htmlFor="tx-direction" className="sr-only">
            Jenis
          </Label>
          <Select
            id="tx-direction"
            value={direction}
            onChange={(event) =>
              setDirection(event.target.value as Direction)
            }
          >
            <option value="all">Masuk dan keluar</option>
            <option value="in">Hanya masuk</option>
            <option value="out">Hanya keluar</option>
          </Select>
        </div>
      </div>

      <p className="text-[11px] text-muted-foreground tabular-nums">
        {filtered.length} dari {rows.length} transaksi
      </p>

      {filtered.length === 0 && rows.length > 0 ? (
        <p className="rounded-xl border border-line bg-muted/40 px-3 py-6 text-center text-[12.5px] text-muted-foreground">
          Tidak ada transaksi yang cocok dengan pencarian atau filter.
        </p>
      ) : (
        <TransactionList
          key={`${bookId}-${resetSignal}`}
          rows={filtered}
          bookId={bookId}
          today={today}
          canWrite={canWrite}
          transfers={transfers}
        />
      )}
    </div>
  );
}

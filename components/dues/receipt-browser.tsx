"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateID } from "@/lib/domain/date";
import { periodShort, type Receipt, type ReceiptPeriod } from "@/lib/domain/dues";
import { formatRupiah } from "@/lib/domain/money";

/** "01–06/2026", "01, 03/2026", or a list when the periods span years. */
function periodsLabel(periods: readonly ReceiptPeriod[]): string {
  const years = [...new Set(periods.map((item) => item.year))];
  if (years.length === 1) {
    const months = periods
      .map((item) => item.month)
      .sort((a, b) => a - b)
      .map((month) => String(month).padStart(2, "0"));
    const numeric = months.map((month) => Number(month));
    const contiguous = numeric.every(
      (month, index) => index === 0 || month === numeric[index - 1] + 1,
    );
    const range =
      contiguous && months.length > 1
        ? `${months[0]}–${months[months.length - 1]}`
        : months.join(", ");
    return `${range}/${years[0]}`;
  }
  return periods.map((item) => periodShort(item.year, item.month)).join(", ");
}

/**
 * Receipt list with a KK search and a year filter (ADR 0018). The list is the
 * page content; filtering happens on the already-loaded rows.
 */
export function ReceiptBrowser({ receipts }: { receipts: Receipt[] }) {
  const [query, setQuery] = useState("");
  const [year, setYear] = useState("all");

  const years = useMemo(
    () =>
      [...new Set(receipts.map((receipt) => receipt.date.slice(0, 4)))]
        .filter((item) => /^\d{4}$/.test(item))
        .sort((a, b) => b.localeCompare(a)),
    [receipts],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return receipts.filter((receipt) => {
      if (year !== "all" && !receipt.date.startsWith(year)) return false;
      if (!needle) return true;
      const haystack =
        `${receipt.number} ${receipt.household.houseNo} ${receipt.household.headName}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [receipts, query, year]);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1">
          <Label htmlFor="receipt-search">Cari kuitansi atau KK</Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="receipt-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nomor kuitansi, nomor rumah, atau nama"
              className="pl-9"
            />
          </div>
        </div>
        <div className="space-y-1 sm:w-40">
          <Label htmlFor="receipt-year">Tahun</Label>
          <Select
            id="receipt-year"
            value={year}
            onChange={(event) => setYear(event.target.value)}
          >
            <option value="all">Semua tahun</option>
            {years.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <p className="text-xs text-muted-foreground tabular-nums">
        {filtered.length} dari {receipts.length} kuitansi
      </p>

      {filtered.length === 0 ? (
        <p className="rounded-md border border-border bg-muted/40 px-3 py-6 text-center text-sm text-muted-foreground">
          Tidak ada kuitansi yang cocok dengan pencarian atau filter.
        </p>
      ) : (
        <>
          {/* Phone: one stacked row per receipt, no horizontal scroll. */}
          <ul className="divide-y divide-border rounded-md border border-border sm:hidden">
            {filtered.map((receipt) => (
              <li key={receipt.number} className="px-3 py-2">
                <Link
                  href={`/iuran/${encodeURIComponent(receipt.number)}`}
                  className="flex min-h-11 items-center justify-between gap-3"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium tabular-nums">
                      {receipt.number}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {receipt.household.houseNo} —{" "}
                      {receipt.household.headName}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">
                    {formatRupiah(receipt.total)}
                  </span>
                </Link>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {formatDateID(receipt.date)} · {periodsLabel(receipt.periods)}
                </p>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>No Kuitansi</TableHead>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>KK</TableHead>
                  <TableHead>Periode</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((receipt) => (
                  <TableRow key={receipt.number}>
                    <TableCell>
                      <Link
                        href={`/iuran/${encodeURIComponent(receipt.number)}`}
                        className="inline-flex min-h-11 items-center font-medium underline-offset-4 hover:underline tabular-nums"
                      >
                        {receipt.number}
                      </Link>
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {formatDateID(receipt.date)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {receipt.household.houseNo} —{" "}
                      {receipt.household.headName}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {periodsLabel(receipt.periods)}
                    </TableCell>
                    <TableCell className="text-right font-medium whitespace-nowrap tabular-nums">
                      {formatRupiah(receipt.total)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}

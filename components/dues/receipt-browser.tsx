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
 * Receipt list with a KK search and a year filter. Filtering happens on the
 * already-loaded rows.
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
          <Label htmlFor="receipt-search" className="sr-only">
            Cari nomor kuitansi, nomor rumah, atau nama
          </Label>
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
              placeholder="Cari nomor kuitansi, nomor rumah, atau nama"
              className="pl-9"
            />
          </div>
        </div>
        <div className="space-y-1 sm:w-40">
          <Label htmlFor="receipt-year" className="sr-only">
            Tahun
          </Label>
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

      <p className="text-[11px] text-muted-foreground tabular-nums">
        {filtered.length} dari {receipts.length} kuitansi
      </p>

      {filtered.length === 0 ? (
        <p className="rounded-xl border border-line bg-muted/40 px-3 py-6 text-center text-[12.5px] text-muted-foreground">
          Tidak ada kuitansi yang cocok dengan pencarian atau filter.
        </p>
      ) : (
        <>
          {/* Phone: one compact card row per receipt. */}
          <ul className="divide-y divide-line-soft rounded-xl border border-line/80 sm:hidden">
            {filtered.map((receipt) => (
              <li key={receipt.number} className="px-3 py-2.5">
                <Link
                  href={`/iuran/${encodeURIComponent(receipt.number)}`}
                  className="flex min-h-11 items-start justify-between gap-3"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[12.5px] font-semibold text-blue tabular-nums">
                      {receipt.number}
                    </span>
                    <span className="block truncate text-[11.5px] font-medium text-ink-soft">
                      {receipt.household.houseNo} —{" "}
                      {receipt.household.headName}
                    </span>
                  </span>
                  <span className="shrink-0 text-[12.5px] font-bold tabular-nums text-ink">
                    {formatRupiah(receipt.total)}
                  </span>
                </Link>
                <p className="text-[10.5px] text-muted-foreground tabular-nums">
                  {periodsLabel(receipt.periods)} · {formatDateID(receipt.date)}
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
                        className="inline-flex min-h-11 items-center text-[12px] font-semibold text-blue underline-offset-4 hover:underline tabular-nums"
                      >
                        {receipt.number}
                      </Link>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                      {formatDateID(receipt.date)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-medium text-ink">
                      {receipt.household.houseNo} —{" "}
                      {receipt.household.headName}
                    </TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">
                      {periodsLabel(receipt.periods)}
                    </TableCell>
                    <TableCell className="text-right font-bold whitespace-nowrap tabular-nums">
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

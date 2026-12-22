"use client";

import { useState } from "react";
import { CalendarX2, ChevronDown, ChevronUp } from "lucide-react";
import { EmptyState } from "@/components/shell/empty-state";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import Link from "next/link";
import { MONTH_NAMES_ID, periodLabel } from "@/lib/domain/dues";
import { formatRupiah } from "@/lib/domain/money";
import type { ArrearsEntry } from "@/lib/domain/dues";

function shortPeriod(year: number, month: number): string {
  return `${MONTH_NAMES_ID[month - 1]?.slice(0, 3) ?? month} ${year}`;
}

export function ArrearsList({
  entries,
  year,
}: {
  entries: ArrearsEntry[];
  year: number;
}) {
  const [showAll, setShowAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const mobileEntries = showAll ? entries : entries.slice(0, 5);
  const totalPeriods = entries.reduce((sum, entry) => sum + entry.unpaid.length, 0);
  const total = entries.reduce((sum, entry) => sum + entry.total, 0);

  return (
    <Card>
      <CardHeader className="gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Daftar tunggakan {year}</CardTitle>
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-ink-soft sm:hidden">
            {entries.length} KK
          </span>
        </div>
        <CardDescription>
          Diurutkan dari periode tertunggak paling lama.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        {entries.length === 0 ? (
          <EmptyState
            icon={CalendarX2}
            title="Tidak ada tunggakan"
            description="Semua KK aktif sudah lunas untuk periode yang lewat."
            action={
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/iuran">Buka Iuran</Link>
              </Button>
            }
          />
        ) : (
          <>
            <ul className="divide-y divide-line-soft px-4 sm:hidden">
              {mobileEntries.map((entry) => {
                const id = entry.household.id;
                const expanded = openId === id;
                return (
                  <li key={id} className="py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-semibold text-ink">
                          {entry.household.houseNo} — {entry.household.headName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                          {entry.unpaid.length} periode
                          {entry.oldest
                            ? ` · tertua ${shortPeriod(entry.oldest.year, entry.oldest.month)}`
                            : ""}
                        </p>
                      </div>
                      <p className="shrink-0 text-[12.5px] font-bold text-rose tabular-nums">
                        {formatRupiah(entry.total)}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={`riwayat-${id}`}
                      onClick={() => setOpenId(expanded ? null : id)}
                      className="mt-1 inline-flex min-h-11 items-center gap-1 text-[11px] font-semibold text-blue"
                    >
                      Lihat riwayat
                      {expanded ? (
                        <ChevronUp className="size-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="size-3.5" aria-hidden="true" />
                      )}
                    </button>
                    {expanded ? (
                      <ul
                        id={`riwayat-${id}`}
                        className="mt-1 space-y-1 rounded-xl bg-muted/60 px-3 py-2 text-[11px]"
                      >
                        {entry.unpaid.map((period) => (
                          <li
                            key={`${period.year}-${period.month}`}
                            className="flex items-center justify-between gap-3"
                          >
                            <span className="text-muted-foreground">
                              {periodLabel(period.year, period.month)}
                            </span>
                            <span className="font-medium text-rose tabular-nums">
                              {formatRupiah(period.amount)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>

            {entries.length > 5 ? (
              <div className="px-4 pt-2 sm:hidden">
                <button
                  type="button"
                  onClick={() => setShowAll((value) => !value)}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-xl bg-blue-soft px-3 text-[12px] font-semibold text-blue"
                >
                  {showAll
                    ? "Tampilkan lebih sedikit"
                    : `Tampilkan semua ${entries.length} KK →`}
                </button>
              </div>
            ) : null}

            <div className="hidden overflow-x-auto sm:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>No Rumah</TableHead>
                    <TableHead>KK</TableHead>
                    <TableHead className="text-right">
                      Periode belum bayar
                    </TableHead>
                    <TableHead>Periode tertua</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map((entry) => (
                    <TableRow key={entry.household.id}>
                      <TableCell className="font-medium text-ink tabular-nums">
                        {entry.household.houseNo}
                      </TableCell>
                      <TableCell className="font-medium text-ink">
                        {entry.household.headName}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {entry.unpaid.length}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                        {entry.oldest
                          ? periodLabel(entry.oldest.year, entry.oldest.month)
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right font-bold whitespace-nowrap text-rose tabular-nums">
                        {formatRupiah(entry.total)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={4} className="font-semibold text-ink">
                      Total {entries.length} KK · {totalPeriods} periode
                    </TableCell>
                    <TableCell className="text-right font-bold text-rose tabular-nums">
                      {formatRupiah(total)}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

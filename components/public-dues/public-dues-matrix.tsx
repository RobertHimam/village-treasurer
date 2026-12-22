"use client";

import { useEffect, useRef } from "react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MONTH_NAMES_ID } from "@/lib/domain/dues";
import type {
  PublicDuesCellState,
  PublicDuesRow,
} from "@/lib/domain/public-dues";
import { cn } from "@/lib/utils";

interface StatusStyle {
  label: string;
  symbol: string;
  box: string;
}

const STATUS_STYLES: Record<PublicDuesCellState, StatusStyle> = {
  paid: {
    label: "Lunas",
    symbol: "✓",
    box: "bg-emerald-soft text-emerald",
  },
  unpaid: {
    label: "Belum lunas",
    symbol: "!",
    box: "bg-rose-soft text-rose",
  },
  not_recorded: {
    label: "Tidak tercatat",
    symbol: "·",
    box: "bg-muted text-muted-foreground",
  },
  not_due: {
    label: "Belum jatuh tempo",
    symbol: "–",
    box: "bg-muted text-muted-foreground",
  },
  unvalued: {
    label: "Belum ada tarif",
    symbol: "?",
    box: "bg-amber-soft text-amber",
  },
};

const LEGEND_ORDER: PublicDuesCellState[] = [
  "paid",
  "unpaid",
  "not_recorded",
  "not_due",
  "unvalued",
];

function StatusMark({ state }: { state: PublicDuesCellState }) {
  const style = STATUS_STYLES[state];
  return (
    <span
      className={cn(
        "inline-flex size-6 items-center justify-center rounded-md text-[11px] font-semibold",
        style.box,
      )}
      title={style.label}
    >
      <span aria-hidden="true">{style.symbol}</span>
      <span className="sr-only">{style.label}</span>
    </span>
  );
}

/** Public read-only matrix: active KK × 12 months, status symbols and text only. */
export function PublicDuesMatrix({
  rows,
  year,
}: {
  rows: PublicDuesRow[];
  year: number;
}) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // On phones start at the most recent months (right) while Jan–Des stay in
    // the DOM and reachable by horizontal scroll.
    const container = rootRef.current?.querySelector<HTMLElement>(
      '[data-slot="table-container"]',
    );
    if (container && window.matchMedia("(max-width: 639px)").matches) {
      container.scrollLeft = container.scrollWidth;
    }
  }, [rows, year]);

  return (
    <div ref={rootRef} className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-[1.375rem] leading-tight font-bold tracking-tight text-ink sm:text-[1.625rem]">
          Status iuran {year}
        </h2>
        <p className="hidden max-w-2xl text-[13px] text-muted-foreground sm:block">
          Status iuran bulanan tiap KK aktif. Halaman ini hanya menampilkan
          status, tanpa nominal atau bukti pembayaran.
        </p>
        <p className="max-w-2xl text-[12px] leading-relaxed text-muted-foreground sm:hidden">
          Status iuran bulanan tiap KK aktif. Tanpa nominal atau bukti
          pembayaran.
        </p>
      </div>

      <div className="space-y-3">
        <ul
          aria-label="Legenda status"
          className="flex flex-wrap gap-2 text-[11px] text-ink-soft"
        >
          {LEGEND_ORDER.map((state) => {
            const style = STATUS_STYLES[state];
            return (
              <li
                key={state}
                className="inline-flex items-center gap-1.5 rounded-full border border-line-soft bg-card px-2.5 py-1"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "inline-flex size-4 items-center justify-center rounded-full text-[10px] font-bold",
                    style.box,
                  )}
                >
                  {style.symbol}
                </span>
                <span>{style.label}</span>
              </li>
            );
          })}
        </ul>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Tidak tercatat berarti bulan tersebut belum pernah dicatat per KK,
          bukan tunggakan. Bulan berjalan yang belum dibayar tampil sebagai
          belum lunas.{" "}
          <span className="font-semibold text-blue sm:hidden">
            Geser tabel untuk bulan lainnya →
          </span>
        </p>
      </div>

      <Card>
        <CardContent className="space-y-3 pt-1">
          {rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Belum ada KK aktif untuk ditampilkan.
            </p>
          ) : (
            <Table containerClassName="max-h-[70dvh] overflow-auto">
              <TableCaption className="sr-only">
                Status iuran {year} untuk {rows.length} KK aktif
              </TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky top-0 left-0 z-20 w-[9.5rem] min-w-[9.5rem] bg-card leading-tight whitespace-normal sm:hidden">
                    Nomor Rumah / Nama KK
                  </TableHead>
                  <TableHead className="sticky top-0 left-0 z-20 hidden min-w-28 bg-card sm:table-cell">
                    Nomor Rumah
                  </TableHead>
                  <TableHead className="sticky top-0 z-10 hidden min-w-44 bg-card sm:table-cell">
                    Nama Kepala Keluarga
                  </TableHead>
                  {MONTH_NAMES_ID.map((month) => (
                    <TableHead
                      key={month}
                      scope="col"
                      title={month}
                      className="sticky top-0 z-10 w-12 min-w-12 bg-card text-center text-[11px]"
                    >
                      <span aria-hidden="true">{month.slice(0, 3)}</span>
                      <span className="sr-only">{month}</span>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, index) => (
                  <TableRow key={`${row.houseNo}-${index}`}>
                    <th
                      scope="row"
                      className="sticky left-0 z-10 w-[9.5rem] min-w-[9.5rem] max-w-[9.5rem] bg-card p-2 text-left align-middle font-medium whitespace-normal sm:hidden"
                    >
                      <span className="block truncate text-[11px] font-semibold text-ink tabular-nums">
                        {row.houseNo}
                      </span>
                      <span className="block truncate text-[11.5px] font-medium text-muted-foreground">
                        {row.headName}
                      </span>
                    </th>
                    <th
                      scope="row"
                      className="sticky left-0 z-10 hidden bg-card p-2 text-left align-middle font-semibold whitespace-nowrap text-ink tabular-nums sm:table-cell"
                    >
                      {row.houseNo}
                    </th>
                    <th
                      scope="row"
                      className="hidden p-2 text-left align-middle font-medium whitespace-nowrap text-ink sm:table-cell"
                    >
                      {row.headName}
                    </th>
                    {row.cells.map((cell) => (
                      <TableCell key={cell.month} className="text-center">
                        <StatusMark state={cell.state} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue/15 bg-blue-soft px-3.5 py-2.5 text-[11px] text-ink-soft">
            <p>
              <span className="hidden sm:inline">
                Halaman ini hanya-baca. Hubungi pengurus RT untuk pertanyaan.
              </span>
              <span className="sm:hidden">Halaman hanya-baca</span>
            </p>
            <p className="font-semibold text-ink-soft tabular-nums">
              {rows.length} KK aktif · {year}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

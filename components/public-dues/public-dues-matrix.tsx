import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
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
  className: string;
}

const STATUS_STYLES: Record<PublicDuesCellState, StatusStyle> = {
  paid: { label: "Lunas", symbol: "✓", className: "text-primary" },
  unpaid: {
    label: "Belum lunas",
    symbol: "!",
    className: "font-semibold text-destructive",
  },
  not_recorded: {
    label: "Tidak tercatat",
    symbol: "·",
    className: "text-muted-foreground",
  },
  not_due: {
    label: "Belum jatuh tempo",
    symbol: "–",
    className: "text-muted-foreground",
  },
  unvalued: {
    label: "Belum ada tarif",
    symbol: "?",
    className: "text-muted-foreground",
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
    <span className={style.className} title={style.label}>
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
  return (
    <Card>
      <CardHeader className="gap-1">
        <h2 className="text-base leading-tight font-semibold tracking-tight">
          Status iuran {year}
        </h2>
        <CardDescription>
          {rows.length} KK aktif, urut sesuai data KK. Bila tabel terpotong,
          geser ke samping.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul
          aria-label="Legenda status"
          className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
        >
          {LEGEND_ORDER.map((state) => {
            const style = STATUS_STYLES[state];
            return (
              <li key={state} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className={cn(style.className)}>
                  {style.symbol}
                </span>
                <span>{style.label}</span>
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-muted-foreground">
          Tidak tercatat berarti bulan tersebut belum pernah dicatat per KK,
          bukan tunggakan. Bulan berjalan yang belum dibayar tampil sebagai
          belum lunas.
        </p>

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
                    className="sticky top-0 z-10 w-12 min-w-12 bg-card text-center text-xs"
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
                    <span className="block truncate text-xs font-medium tracking-wide text-muted-foreground tabular-nums">
                      {row.houseNo}
                    </span>
                    <span className="block truncate text-sm font-medium">
                      {row.headName}
                    </span>
                  </th>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 hidden bg-card p-2 text-left align-middle font-medium whitespace-nowrap tabular-nums sm:table-cell"
                  >
                    {row.houseNo}
                  </th>
                  <th
                    scope="row"
                    className="hidden p-2 text-left align-middle font-medium whitespace-nowrap sm:table-cell"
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
      </CardContent>
    </Card>
  );
}

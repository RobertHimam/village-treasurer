import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  HandCoins,
  Info,
  ReceiptText,
  UsersRound,
  Wallet,
} from "lucide-react";
import { CopyDetailButton } from "@/components/copy-detail-button";
import { EmptyState } from "@/components/shell/empty-state";
import { Kpi, KpiRow } from "@/components/shell/kpi";
import { PageHeader } from "@/components/shell/page-header";
import { SetupNotice } from "@/components/setup-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateID, todayISO } from "@/lib/domain/date";
import type { ArrearsEntry } from "@/lib/domain/dues";
import { bookBalance } from "@/lib/domain/ledger";
import { formatRupiah } from "@/lib/domain/money";
import type { Book, Household, LedgerRow } from "@/lib/domain/types";
import { requireUser } from "@/lib/server/auth";
import { isDemoMode } from "@/lib/server/demo";
import { isGoogleConfigured } from "@/lib/server/env";
import { toPageError, type PageError } from "@/lib/server/page-error";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import {
  getArrears,
  listBooks,
  listHouseholds,
  listReceipts,
} from "@/lib/sheets/service";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function RingkasanPage() {
  const user = await requireUser();
  const canWrite = user.role === "bendahara";
  const today = todayISO();
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = today.slice(0, 7);

  if (!isGoogleConfigured() && !isDemoMode()) {
    return (
      <div className="space-y-4">
        <PageHeader
          id="tour-ringkasan-header"
          title="Ringkasan"
          description="Posisi kas dan iuran RT dalam satu tampilan."
        />
        <SetupNotice />
      </div>
    );
  }

  const books: Array<{ book: Book; balance: number }> = [];
  let recent: Array<{ row: LedgerRow; bookName: string }> = [];
  let receiptsThisMonth = 0;
  let receiptsThisMonthCount = 0;
  let arrears: ArrearsEntry[] = [];
  let households: Household[] = [];
  let loadError: PageError | null = null;

  try {
    const deps = getSheetServiceDeps();
    const [allBooks, receipts, arrearsView, allHouseholds] = await Promise.all([
      listBooks(deps),
      listReceipts(deps),
      getArrears(deps, currentYear),
      listHouseholds(deps),
    ]);
    households = allHouseholds;

    const ledgerRows: Array<{ row: LedgerRow; bookName: string }> = [];
    for (const book of allBooks) {
      const ledger = await deps.ledgers.read(book.tab);
      books.push({ book, balance: bookBalance(ledger.rows) });
      for (const row of ledger.rows) {
        ledgerRows.push({ row, bookName: book.name });
      }
    }

    recent = ledgerRows
      .filter((item) => item.row.date)
      .sort((a, b) => {
        if (a.row.date !== b.row.date) return a.row.date < b.row.date ? 1 : -1;
        return b.row.rowNumber - a.row.rowNumber;
      })
      .slice(0, 5);

    const thisMonth = receipts.filter((receipt) =>
      receipt.date.startsWith(currentMonth),
    );
    receiptsThisMonth = thisMonth.reduce(
      (sum, receipt) => sum + receipt.total,
      0,
    );
    receiptsThisMonthCount = thisMonth.length;
    arrears = arrearsView.entries;
  } catch (error) {
    loadError = toPageError(error);
  }

  const totalBalance = books.reduce((sum, item) => sum + item.balance, 0);
  const totalArrears = arrears.reduce((sum, entry) => sum + entry.total, 0);
  const activeHouseholds = households.filter((item) => item.active).length;

  return (
    <div className="space-y-5">
      <PageHeader
        id="tour-ringkasan-header"
        title="Ringkasan"
        description="Posisi kas, iuran bulan ini, dan tunggakan dalam satu tampilan."
        actions={
          canWrite ? (
            <Button asChild className="min-h-11">
              <Link href="/iuran?aksi=baru">
                <HandCoins aria-hidden="true" />
                Terima iuran
              </Link>
            </Button>
          ) : undefined
        }
      />

      {loadError ? (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>Gagal membaca data</AlertTitle>
          <AlertDescription>
            {loadError.message}
            <span className="ml-1 text-xs opacity-80">({loadError.code})</span>
            <CopyDetailButton
              text={`${loadError.message} (${loadError.code})`}
            />
          </AlertDescription>
        </Alert>
      ) : null}

      <KpiRow>
        <Kpi label="Total saldo" value={formatRupiah(totalBalance)} />
        <Kpi
          label="Iuran bulan ini"
          value={formatRupiah(receiptsThisMonth)}
          hint={`${receiptsThisMonthCount} kuitansi`}
        />
        <Kpi
          label={`Tunggakan ${currentYear}`}
          value={formatRupiah(totalArrears)}
          tone={totalArrears > 0 ? "danger" : "default"}
          hint={`${arrears.length} KK menunggak`}
        />
        <Kpi
          label="KK aktif"
          value={String(activeHouseholds)}
          hint={`dari ${households.length} KK terdaftar`}
        />
      </KpiRow>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="gap-1">
            <CardTitle>Saldo per buku</CardTitle>
            <CardDescription>
              Saldo berjalan tiap tab kas. Klik untuk melihat transaksinya.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            {books.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="Belum ada buku kas"
                description="Buat buku pertama di halaman Buku Kas."
                action={
                  canWrite ? (
                    <Button asChild variant="outline" className="min-h-11">
                      <Link href="/buku">Buka Buku Kas</Link>
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <ul className="divide-y divide-border">
                {books.map(({ book, balance }) => (
                  <li key={book.id}>
                    <Link
                      href={`/transaksi?buku=${book.id}`}
                      className="flex min-h-12 items-center justify-between gap-3 px-4 transition-colors hover:bg-muted/60 sm:px-5"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Wallet
                          className="size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span className="truncate text-sm font-medium">
                          {book.name}
                        </span>
                        {book.active ? null : (
                          <Badge variant="secondary">nonaktif</Badge>
                        )}
                      </span>
                      <span className="flex items-center gap-1">
                        <span
                          className={cn(
                            "text-sm font-semibold tabular-nums",
                            balance < 0 && "text-destructive",
                          )}
                        >
                          {formatRupiah(balance)}
                        </span>
                        <ArrowUpRight
                          className="size-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="gap-1">
            <CardTitle>Tunggakan teratas</CardTitle>
            <CardDescription>
              Lima KK dengan tunggakan tertua tahun {currentYear}.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            {arrears.length === 0 ? (
              <EmptyState
                icon={ReceiptText}
                title="Tidak ada tunggakan"
                description="Semua KK aktif sudah lunas untuk periode yang lewat."
              />
            ) : (
              <ul className="divide-y divide-border">
                {arrears.slice(0, 5).map((entry) => (
                  <li
                    key={entry.household.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {entry.household.houseNo} —{" "}
                        {entry.household.headName}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {entry.unpaid.length} periode
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-destructive tabular-nums">
                      {formatRupiah(entry.total)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>Transaksi terbaru</CardTitle>
            <CardDescription>
              Lima transaksi terakhir dari semua buku kas.
            </CardDescription>
          </div>
          <Button asChild variant="ghost" size="sm" className="min-h-11">
            <Link href="/transaksi">Lihat semua</Link>
          </Button>
        </CardHeader>
        <CardContent className="px-0">
          {recent.length === 0 ? (
            <EmptyState
              icon={UsersRound}
              title="Belum ada transaksi"
              description="Transaksi yang dicatat di buku kas akan muncul di sini."
            />
          ) : (
            <>
              {/* Phone: stacked rows; the table only from sm up. */}
              <ul className="divide-y divide-border sm:hidden">
                {recent.map(({ row, bookName }) => (
                  <li
                    key={`${bookName}-${row.rowNumber}`}
                    className="flex items-start justify-between gap-3 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-sm font-medium">
                        {row.description || "—"}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {row.date ? formatDateID(row.date) : "—"} · {bookName}
                      </p>
                    </div>
                    <p
                      className={cn(
                        "shrink-0 text-sm font-semibold tabular-nums",
                        row.amountIn > 0
                          ? "text-emerald-700"
                          : "text-rose-700",
                      )}
                    >
                      {row.amountIn > 0
                        ? `+${formatRupiah(row.amountIn)}`
                        : `-${formatRupiah(row.amountOut)}`}
                    </p>
                  </li>
                ))}
              </ul>

              <div className="hidden overflow-x-auto sm:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Keterangan</TableHead>
                      <TableHead>Buku</TableHead>
                      <TableHead className="text-right">Nominal</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recent.map(({ row, bookName }) => (
                      <TableRow key={`${bookName}-${row.rowNumber}`}>
                        <TableCell className="whitespace-nowrap tabular-nums">
                          {row.date ? formatDateID(row.date) : "—"}
                        </TableCell>
                        <TableCell className="max-w-[20rem]">
                          <span
                            className="line-clamp-1"
                            title={row.description}
                          >
                            {row.description || "—"}
                          </span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">
                          {bookName}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right font-medium whitespace-nowrap tabular-nums",
                            row.amountIn > 0
                              ? "text-emerald-700"
                              : "text-rose-700",
                          )}
                        >
                          {row.amountIn > 0
                            ? `+${formatRupiah(row.amountIn)}`
                            : `-${formatRupiah(row.amountOut)}`}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {!loadError ? (
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Angka diambil dari spreadsheet saat halaman dibuka. Tunggakan hanya
          menghitung periode yang sudah lewat dan tercatat per KK.
        </p>
      ) : null}
    </div>
  );
}

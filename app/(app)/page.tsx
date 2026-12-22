import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarX2,
  ChevronRight,
  CircleDollarSign,
  Flag,
  HeartHandshake,
  Info,
  Plus,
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
import { formatDateID, formatDateLongID, todayISO } from "@/lib/domain/date";
import type { ArrearsEntry } from "@/lib/domain/dues";
import { MONTH_NAMES_ID } from "@/lib/domain/dues";
import { bookBalance } from "@/lib/domain/ledger";
import { formatRupiah, formatRupiahCompact } from "@/lib/domain/money";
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

const BOOK_ICONS = [Wallet, HeartHandshake, Flag, BookOpen];
const BOOK_TONES = [
  { box: "bg-blue-soft text-blue", bar: "bg-blue" },
  { box: "bg-emerald-soft text-emerald", bar: "bg-emerald" },
  { box: "bg-amber-soft text-amber", bar: "bg-amber" },
  { box: "bg-rose-soft text-rose", bar: "bg-rose" },
];

function shortBookName(name: string): string {
  if (name === "Kas RT") return name;
  return name.replace(/^Kas\s+/i, "");
}

export default async function RingkasanPage() {
  const user = await requireUser();
  const canWrite = user.role === "bendahara";
  const today = todayISO();
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = today.slice(0, 7);
  const todayLong = formatDateLongID(today);
  const avatarInitial =
    user.email.trim().charAt(0).toUpperCase() || "B";

  if (!isGoogleConfigured() && !isDemoMode()) {
    return (
      <div className="space-y-4">
        <PageHeader
          id="tour-ringkasan-header"
          title="Ringkasan"
          description="Posisi kas, iuran bulan ini, dan tunggakan dalam satu tampilan."
        />
        <SetupNotice />
      </div>
    );
  }

  const books: Array<{ book: Book; balance: number; count: number }> = [];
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
      books.push({
        book,
        balance: bookBalance(ledger.rows),
        count: ledger.rows.length,
      });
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
  const activeBookCount = books.filter((item) => item.book.active).length;
  const totalArrears = arrears.reduce((sum, entry) => sum + entry.total, 0);
  const activeHouseholds = households.filter((item) => item.active).length;
  const currentMonthName = MONTH_NAMES_ID[Number(today.slice(5, 7)) - 1];
  const barBase = books.reduce(
    (sum, item) => sum + Math.max(item.balance, 0),
    0,
  );
  const topArrears = arrears.slice(0, 5);

  return (
    <div className="space-y-5">
      <PageHeader
        id="tour-ringkasan-header"
        title="Ringkasan"
        description="Posisi kas, iuran bulan ini, dan tunggakan dalam satu tampilan."
        mobileDescription={todayLong}
        actions={
          <>
            {canWrite ? (
              <div className="hidden items-center gap-2 sm:flex">
                <Button asChild variant="outline" className="min-h-11">
                  <Link href="/transaksi?aksi=baru">
                    <Plus aria-hidden="true" />
                    Catat transaksi
                  </Link>
                </Button>
                <Button asChild className="min-h-11">
                  <Link href="/iuran?aksi=baru">
                    <ReceiptText aria-hidden="true" />
                    Terima iuran
                  </Link>
                </Button>
              </div>
            ) : null}
            <span
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-full bg-blue-soft text-[13px] font-bold text-blue sm:hidden"
            >
              {avatarInitial}
            </span>
          </>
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

      {/* Phone: navy hero with consolidated balance and quick actions. */}
      <section className="space-y-3 sm:hidden" aria-label="Total saldo konsolidasi">
        <div className="rounded-2xl bg-navy p-5 text-white shadow-card">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[10px] font-semibold tracking-[0.12em] text-white/65 uppercase">
              Total saldo konsolidasi
            </p>
            <span className="flex size-8 items-center justify-center rounded-lg bg-white/10 text-white">
              <Wallet className="size-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-[1.75rem] leading-tight font-bold tracking-tight tabular-nums">
            {formatRupiah(totalBalance)}
          </p>
          {barBase > 0 ? (
            <div className="mt-4 flex h-1.5 w-full gap-1 overflow-hidden rounded-full bg-white/15">
              {books.map((item, index) => {
                const width =
                  barBase > 0
                    ? (Math.max(item.balance, 0) / barBase) * 100
                    : 0;
                if (width <= 0) return null;
                const tone = BOOK_TONES[index % BOOK_TONES.length];
                return (
                  <span
                    key={item.book.id}
                    className={cn("h-full rounded-full", tone.bar)}
                    style={{ width: `${Math.max(width, 2)}%` }}
                  />
                );
              })}
            </div>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
            {books.map((item) => (
              <div key={item.book.id} className="min-w-0">
                <p className="text-[10px] text-white/55">
                  {shortBookName(item.book.name)}
                </p>
                <p className="text-[11px] font-semibold tabular-nums">
                  {formatRupiahCompact(item.balance)}
                </p>
              </div>
            ))}
          </div>
        </div>

        {canWrite ? (
          <div className="grid grid-cols-2 gap-2">
            <Button asChild className="min-h-11">
              <Link href="/iuran?aksi=baru">
                <ReceiptText aria-hidden="true" />
                Terima iuran
              </Link>
            </Button>
            <Button asChild variant="outline" className="min-h-11">
              <Link href="/transaksi?aksi=baru">
                <Plus aria-hidden="true" />
                Catat transaksi
              </Link>
            </Button>
          </div>
        ) : null}
      </section>

      {/* Desktop KPI row. */}
      <div className="hidden sm:block">
        <KpiRow>
          <Kpi
            tone="dark"
            label="Total saldo"
            value={formatRupiah(totalBalance)}
            hint={`${activeBookCount} buku kas aktif`}
            icon={<Wallet aria-hidden="true" />}
          />
          <Kpi
            label="Iuran bulan ini"
            value={formatRupiah(receiptsThisMonth)}
            hint={`${receiptsThisMonthCount} kuitansi · ${activeHouseholds} KK aktif`}
            icon={<ReceiptText aria-hidden="true" />}
          />
          <Kpi
            label={`Tunggakan ${currentYear}`}
            value={formatRupiah(totalArrears)}
            hint={`${arrears.length} KK menunggak`}
            tone={totalArrears > 0 ? "danger" : "default"}
            icon={<CalendarX2 aria-hidden="true" />}
          />
          <Kpi
            label="KK aktif"
            value={String(activeHouseholds)}
            hint={`dari ${households.length} KK terdaftar`}
            icon={<UsersRound aria-hidden="true" />}
          />
        </KpiRow>
      </div>

      {/* Phone: 2×2 KPI grid. */}
      <div className="grid grid-cols-2 gap-3 sm:hidden">
        <Kpi
          label="Iuran bulan ini"
          value={formatRupiah(receiptsThisMonth)}
          hint={`${receiptsThisMonthCount} kuitansi`}
          tone="positive"
          icon={<ReceiptText aria-hidden="true" />}
        />
        <Kpi
          label={`Tunggakan ${currentYear}`}
          value={formatRupiah(totalArrears)}
          hint={`${arrears.length} KK`}
          tone="danger"
          icon={<CalendarX2 aria-hidden="true" />}
        />
        <Kpi
          label="KK aktif"
          value={String(activeHouseholds)}
          hint={`dari ${households.length} terdaftar`}
          icon={<UsersRound aria-hidden="true" />}
        />
        <Kpi
          label="Kuitansi"
          value={String(receiptsThisMonthCount)}
          hint={`${currentMonthName} ${currentYear}`}
          icon={<CircleDollarSign aria-hidden="true" />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>Saldo per buku</CardTitle>
              <CardDescription>
                Saldo berjalan tiap tab kas. Klik untuk melihat transaksinya.
              </CardDescription>
            </div>
            <Link
              href="/buku"
              className="inline-flex min-h-11 shrink-0 items-center gap-1 text-[12px] font-semibold text-blue hover:underline"
            >
              Lihat semua
            </Link>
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
              <>
                {barBase > 0 ? (
                  <div className="mb-1 flex h-1.5 w-full gap-1 px-5">
                    {books.map((item, index) => {
                      const width =
                        barBase > 0
                          ? (Math.max(item.balance, 0) / barBase) * 100
                          : 0;
                      if (width <= 0) return null;
                      return (
                        <span
                          key={item.book.id}
                          className={cn(
                            "h-full rounded-full",
                            BOOK_TONES[index % BOOK_TONES.length].bar,
                          )}
                          style={{ width: `${Math.max(width, 2)}%` }}
                        />
                      );
                    })}
                  </div>
                ) : null}
                <ul className="divide-y divide-line-soft">
                  {books.map(({ book, balance, count }, index) => {
                    const Icon =
                      BOOK_ICONS[index % BOOK_ICONS.length] ?? Wallet;
                    const tone =
                      BOOK_TONES[index % BOOK_TONES.length] ?? BOOK_TONES[0];
                    return (
                      <li key={book.id}>
                        <Link
                          href={`/transaksi?buku=${book.id}`}
                          className="flex min-h-14 items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/40"
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <span
                              className={cn(
                                "flex size-10 shrink-0 items-center justify-center rounded-xl",
                                tone.box,
                              )}
                            >
                              <Icon className="size-4" aria-hidden="true" />
                            </span>
                            <span className="min-w-0">
                              <span className="flex items-center gap-2">
                                <span className="truncate text-[13px] font-semibold text-ink">
                                  {book.name}
                                </span>
                                {book.active ? null : (
                                  <span className="text-[10px] text-muted-foreground">
                                    nonaktif
                                  </span>
                                )}
                              </span>
                              <span className="mt-0.5 hidden truncate text-[11px] text-muted-foreground sm:block">
                                {book.description || "Tanpa deskripsi"} · {count}{" "}
                                transaksi
                              </span>
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1">
                            <span
                              className={cn(
                                "text-[13px] font-bold tabular-nums",
                                balance < 0 ? "text-rose" : "text-ink",
                              )}
                            >
                              {formatRupiah(balance)}
                            </span>
                            <ChevronRight
                              className="size-4 text-muted-foreground"
                              aria-hidden="true"
                            />
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="hidden lg:flex">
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
              <ul className="divide-y divide-line-soft">
                {topArrears.map((entry) => (
                  <li
                    key={entry.household.id}
                    className="flex items-center justify-between gap-3 px-5 py-2.5"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[12.5px] font-semibold text-ink">
                        {entry.household.houseNo} — {entry.household.headName}
                      </span>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {entry.unpaid.length} periode
                      </span>
                    </span>
                    <span className="shrink-0 text-[12.5px] font-bold text-rose tabular-nums">
                      {formatRupiah(entry.total)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="px-5 pt-3">
              <Link
                href="/tunggakan"
                className="inline-flex min-h-11 items-center gap-1 text-[12px] font-semibold text-blue hover:underline"
              >
                Buka Tunggakan <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="hidden lg:flex">
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>Transaksi terbaru</CardTitle>
            <CardDescription>
              Lima transaksi terakhir dari semua buku kas.
            </CardDescription>
          </div>
          <Button asChild variant="outline" size="sm" className="min-h-11">
            <Link href="/transaksi">
              Lihat semua <ArrowRight aria-hidden="true" />
            </Link>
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
              <ul className="divide-y divide-line-soft sm:hidden">
                {recent.map(({ row, bookName }) => (
                  <li
                    key={`${bookName}-${row.rowNumber}`}
                    className="flex items-start justify-between gap-3 px-4 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-[12.5px] font-medium">
                        {row.description || "—"}
                      </p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {row.date ? formatDateID(row.date) : "—"} · {bookName}
                      </p>
                    </div>
                    <p
                      className={cn(
                        "shrink-0 text-[12.5px] font-semibold tabular-nums",
                        row.amountIn > 0 ? "text-emerald" : "text-rose",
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
                        <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                          {row.date ? formatDateID(row.date) : "—"}
                        </TableCell>
                        <TableCell className="max-w-[20rem]">
                          <span
                            className="line-clamp-1 font-medium text-ink"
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
                            "text-right font-semibold whitespace-nowrap tabular-nums",
                            row.amountIn > 0 ? "text-emerald" : "text-rose",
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
        <p className="flex items-start gap-2 text-[11px] text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Angka diambil dari spreadsheet saat halaman dibuka. Tunggakan hanya
          menghitung periode yang sudah lewat dan tercatat per KK.
        </p>
      ) : null}
    </div>
  );
}

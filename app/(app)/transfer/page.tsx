import Link from "next/link";
import { AlertTriangle, ArrowLeftRight, ArrowRight, Info } from "lucide-react";
import { CopyDetailButton } from "@/components/copy-detail-button";
import { EmptyState } from "@/components/shell/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import {
  WriteBanner,
  WritePanel,
  WriteProvider,
  WriteTrigger,
} from "@/components/shell/write-panel";
import { SetupNotice } from "@/components/setup-notice";
import { TransferForm } from "@/components/transfers/transfer-form";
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
import { bookBalance, findRowGap } from "@/lib/domain/ledger";
import { formatRupiah } from "@/lib/domain/money";
import {
  groupTransfers,
  isTransferGroupIncomplete,
  limitTransferGroups,
  transferBadgeCounts,
} from "@/lib/domain/transfer-groups";
import type { Book, LedgerRow } from "@/lib/domain/types";
import { requireUser } from "@/lib/server/auth";
import { toPageError, type PageError } from "@/lib/server/page-error";
import { isGoogleConfigured } from "@/lib/server/env";
import { isDemoMode } from "@/lib/server/demo";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import {
  getTransferStatuses,
  listBooks,
  type TransferStatus,
} from "@/lib/sheets/service";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

interface TransferRow {
  book: string;
  row: LedgerRow;
}

const STEPS = [
  {
    title: "Pilih dua buku",
    body: "Buku sumber dan tujuan harus berbeda; saldo sumber ditampilkan saat memilih.",
  },
  {
    title: "Jumlah & konfirmasi",
    body: "Transfer di atas saldo memberi peringatan yang bisa dikonfirmasi.",
  },
  {
    title: "Satu pasang baris",
    body: "Kedua baris ditulis bersama dan dihapus bersama, tanpa selisih.",
  },
];

export default async function TransferPage() {
  const user = await requireUser();
  const canWrite = user.role === "bendahara";
  const today = todayISO();

  if (!isGoogleConfigured() && !isDemoMode()) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Transfer"
          description="Satu transfer menulis dua baris: keluar dari buku sumber, masuk ke buku tujuan."
        />
        <SetupNotice />
      </div>
    );
  }

  const balances: Record<string, number> = {};
  let books: Book[] = [];
  const recentTransfers: TransferRow[] = [];
  let transferStatuses = new Map<string, TransferStatus>();
  let broken:
    | { tab: string; rowNumber: number; expected: number; actual: number }
    | null = null;
  let blank: { tab: string; rowNumber: number } | null = null;
  let loadError: PageError | null = null;

  try {
    const deps = getSheetServiceDeps();
    const allBooks = await listBooks(deps);
    books = allBooks.filter((book) => book.active);
    const activeBookIds = new Set(books.map((book) => book.id));
    for (const book of allBooks) {
      const ledger = await deps.ledgers.read(book.tab);
      if (activeBookIds.has(book.id)) {
        balances[book.id] = bookBalance(ledger.rows);
      }
      if (ledger.broken && !broken) {
        broken = {
          tab: book.tab,
          rowNumber: ledger.broken.rowNumber,
          expected: ledger.broken.expected,
          actual: ledger.broken.actual,
        };
      }
      const gap = findRowGap(ledger.rows);
      if (gap !== null && !blank) blank = { tab: book.tab, rowNumber: gap };
      // History includes inactive books so an AUDIT-complete pair whose other
      // side was deactivated still appears as a complete two-row transfer.
      for (const row of ledger.rows) {
        if (row.description.startsWith("Transfer ")) {
          recentTransfers.push({ book: book.name, row });
        }
      }
    }
    transferStatuses = await getTransferStatuses(deps);
  } catch (error) {
    loadError = toPageError(error);
  }

  recentTransfers.sort((a, b) => {
    if (a.row.date !== b.row.date) return a.row.date < b.row.date ? 1 : -1;
    return b.row.rowNumber - a.row.rowNumber;
  });
  const allGroups = loadError
    ? []
    : groupTransfers(recentTransfers, transferStatuses);
  const groups = limitTransferGroups(allGroups, 20);
  const counts = transferBadgeCounts(groups);
  const canTransfer = canWrite && books.length >= 2 && !broken && !blank;

  return (
    <WriteProvider>
      <div className="space-y-4">
        <PageHeader
          title="Transfer"
          description="Satu transfer menulis dua baris: keluar dari buku sumber, masuk ke buku tujuan."
          mobileDescription="Satu pasang baris antar buku"
          actions={
            canTransfer && !loadError ? (
              <WriteTrigger label="Buat transfer" mobileLabel="Buat" />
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

        {loadError ? (
          <Card>
            <EmptyState
              icon={AlertTriangle}
              title="Data transfer belum dapat ditampilkan"
              description="Terjadi kendala saat membaca data. Riwayat, saldo, dan formulir transfer disembunyikan agar tidak menampilkan transfer sebagai belum lengkap atau kosong secara keliru. Muat ulang halaman setelah gangguan selesai."
            />
          </Card>
        ) : (
          <>
        {broken ? (
          <Alert variant="destructive">
            <AlertTriangle />
            <AlertTitle>Saldo tidak berurutan</AlertTitle>
            <AlertDescription>
              Tab {broken.tab} baris {broken.rowNumber}: tertulis{" "}
              {formatRupiah(broken.actual)}, seharusnya{" "}
              {formatRupiah(broken.expected)}. Minta admin atau pengurus
              memperbaikinya; transfer diblokir sampai beres.
              <CopyDetailButton
                text={`Tab ${broken.tab} baris ${broken.rowNumber}: tertulis ${broken.actual}, seharusnya ${broken.expected}`}
              />
            </AlertDescription>
          </Alert>
        ) : null}

        {blank ? (
          <Alert variant="destructive">
            <AlertTriangle />
            <AlertTitle>Ada baris kosong</AlertTitle>
            <AlertDescription>
              Tab {blank.tab} baris {blank.rowNumber} kosong. Minta admin atau
              pengurus menghapusnya; transfer diblokir sampai beres.
              <CopyDetailButton
                text={`Tab ${blank.tab} baris kosong: ${blank.rowNumber}`}
              />
            </AlertDescription>
          </Alert>
        ) : null}

        <WriteBanner />

        {books.length > 0 ? (
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {books.map((book, index) => {
              const balance = balances[book.id] ?? 0;
              const dark = index === 0;
              return (
                <div
                  key={book.id}
                  className={cn(
                    "rounded-2xl border px-3 py-3 shadow-card sm:px-4 sm:py-4",
                    dark
                      ? "border-navy bg-navy text-white shadow-none"
                      : "border-line/80 bg-card",
                  )}
                >
                  <p
                    className={cn(
                      "truncate text-[10px] font-semibold sm:text-[11px]",
                      dark ? "text-white/70" : "text-muted-foreground",
                    )}
                  >
                    {book.name}
                  </p>
                  <p
                    className={cn(
                      "mt-1 text-[11.5px] leading-tight font-bold tabular-nums sm:text-[1.25rem]",
                      dark
                        ? "text-white"
                        : balance < 0
                          ? "text-rose"
                          : "text-ink",
                    )}
                  >
                    {formatRupiah(balance)}
                  </p>
                  {dark ? (
                    <p className="mt-1 hidden text-[11px] text-white/60 sm:block">
                      sumber / tujuan
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}

        {canWrite && books.length < 2 && !loadError ? (
          <Alert>
            <Info />
            <AlertTitle>Butuh minimal dua buku aktif</AlertTitle>
            <AlertDescription>
              Tambahkan buku kas lain di{" "}
              <Link
                href="/buku"
                className="inline-flex min-h-11 items-center font-semibold text-blue underline"
              >
                Buku Kas
              </Link>{" "}
              sebelum membuat transfer.
            </AlertDescription>
          </Alert>
        ) : null}

        <Alert className="sm:hidden">
          <Info />
          <AlertDescription>
            Kedua baris ditulis dan dihapus bersama.
          </AlertDescription>
        </Alert>

        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>Transfer terakhir</CardTitle>
              <CardDescription>
                Setiap transfer muncul sebagai dua baris yang saling terhubung di
                buku sumber dan buku tujuan.
              </CardDescription>
            </div>
            {counts.shown > 0 ? (
              <Badge variant="secondary" className="shrink-0 tabular-nums">
                {counts.shown < counts.expected
                  ? `${counts.shown} dari ${counts.expected} baris`
                  : `${counts.shown} baris`}
              </Badge>
            ) : null}
          </CardHeader>
          <CardContent className="px-0">
            {groups.length === 0 ? (
              <EmptyState
                icon={ArrowLeftRight}
                title="Belum ada transfer"
                description="Pindahkan dana antar buku kas, misalnya dari Kas RT ke DANSOS."
                action={
                  canTransfer ? (
                    <Button asChild variant="outline" className="min-h-11">
                      <Link href="/transfer?aksi=baru">Buat transfer</Link>
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <ul className="space-y-2 px-4 pb-1 sm:hidden">
                  {groups.map((group) => {
                    const incomplete = isTransferGroupIncomplete(group);
                    return (
                    <li
                      key={group.key}
                      className="rounded-xl border border-line/80 bg-card p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[12.5px] font-semibold text-ink">
                            {group.description}
                          </p>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            {group.date ? formatDateID(group.date) : "—"}
                          </p>
                        </div>
                        {incomplete ? (
                          <Badge variant="destructive">
                            Transfer belum lengkap
                          </Badge>
                        ) : (
                          <Badge variant="outline">Transfer</Badge>
                        )}
                      </div>
                      <ul className="mt-2 space-y-1.5 border-t border-line-soft pt-2">
                        {group.rows.map(({ book, row }) => (
                          <li
                            key={`${book}-${row.rowNumber}`}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="text-muted-foreground">
                              {row.amountOut > 0
                                ? `Keluar ${book}`
                                : `Masuk ${book}`}
                            </span>
                            <span
                              className={cn(
                                "font-semibold tabular-nums",
                                row.amountOut > 0
                                  ? "text-rose"
                                  : "text-emerald",
                              )}
                            >
                              {row.amountOut > 0
                                ? `-${formatRupiah(row.amountOut)}`
                                : `+${formatRupiah(row.amountIn)}`}
                            </span>
                          </li>
                        ))}
                      </ul>
                      {incomplete ? (
                        <p className="mt-2 text-[11px] text-rose">
                          Pasangannya tidak ada. Hapus baris ini untuk
                          membersihkannya.
                        </p>
                      ) : null}
                    </li>
                    );
                  })}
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
                      {groups.map((group) => {
                        const incomplete = isTransferGroupIncomplete(group);
                        return (
                        <TableRow key={group.key}>
                          <TableCell className="align-top text-muted-foreground tabular-nums">
                            {group.date ? formatDateID(group.date) : "—"}
                          </TableCell>
                          <TableCell className="align-top">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-ink">
                                {group.description}
                              </span>
                              <Badge variant="outline">Transfer</Badge>
                              {incomplete ? (
                                <Badge variant="destructive">
                                  Transfer belum lengkap
                                </Badge>
                              ) : null}
                            </div>
                            {incomplete ? (
                              <p className="mt-1 text-[11px] text-rose">
                                Pasangannya tidak ada. Hapus baris ini untuk
                                membersihkannya.
                              </p>
                            ) : null}
                          </TableCell>
                          <TableCell className="align-top">
                            <div className="space-y-1.5">
                              {group.rows.map(({ book, row }) => (
                                <p
                                  key={`book-${book}-${row.rowNumber}`}
                                  className="text-muted-foreground"
                                >
                                  {row.amountOut > 0
                                    ? `Keluar · ${book}`
                                    : `Masuk · ${book}`}
                                </p>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell className="text-right align-top">
                            <div className="space-y-1.5">
                              {group.rows.map(({ book, row }) => (
                                <p
                                  key={`amount-${book}-${row.rowNumber}`}
                                  className={cn(
                                    "font-semibold tabular-nums",
                                    row.amountOut > 0
                                      ? "text-rose"
                                      : "text-emerald",
                                  )}
                                >
                                  {row.amountOut > 0
                                    ? `-${formatRupiah(row.amountOut)}`
                                    : `+${formatRupiah(row.amountIn)}`}
                                </p>
                              ))}
                            </div>
                          </TableCell>
                        </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <div className="hidden gap-3 lg:grid lg:grid-cols-3">
          {STEPS.map((step, index) => (
            <div
              key={step.title}
              className="flex gap-3 rounded-2xl border border-line/80 bg-card p-4 shadow-card"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-blue-soft text-[12px] font-bold text-blue">
                {index + 1}
              </span>
              <div>
                <p className="text-[13px] font-bold text-ink">{step.title}</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                  {step.body}
                </p>
              </div>
            </div>
          ))}
        </div>

        <p className="hidden items-center gap-2 text-[11px] text-muted-foreground sm:flex lg:hidden">
          <ArrowRight className="size-3.5" aria-hidden="true" />
          Kedua baris ditulis dan dihapus bersama.
        </p>

        {canTransfer ? (
          <WritePanel
            title="Buat transfer"
            description="Kedua baris ditulis bersama dan dihapus bersama. Saldo sumber akan berkurang, saldo tujuan bertambah."
          >
            <TransferForm
              books={books}
              balances={balances}
              defaultSourceId={books[0].id}
              today={today}
            />
          </WritePanel>
        ) : null}
          </>
        )}
      </div>
    </WriteProvider>
  );
}

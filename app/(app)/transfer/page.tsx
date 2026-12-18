import Link from "next/link";
import { AlertTriangle, ArrowLeftRight, Info } from "lucide-react";
import { CopyDetailButton } from "@/components/copy-detail-button";
import { EmptyState } from "@/components/shell/empty-state";
import { Kpi, KpiRow } from "@/components/shell/kpi";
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
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDateID, todayISO } from "@/lib/domain/date";
import { bookBalance, findRowGap } from "@/lib/domain/ledger";
import { formatRupiah } from "@/lib/domain/money";
import type { Book, LedgerRow } from "@/lib/domain/types";
import { requireUser } from "@/lib/server/auth";
import { toPageError, type PageError } from "@/lib/server/page-error";
import { isGoogleConfigured } from "@/lib/server/env";
import { isDemoMode } from "@/lib/server/demo";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import { listBooks } from "@/lib/sheets/service";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function TransferPage() {
  const user = await requireUser();
  const canWrite = user.role === "bendahara";
  const today = todayISO();

  if (!isGoogleConfigured() && !isDemoMode()) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Transfer"
          description="Pindahkan dana antar buku kas sebagai satu pasangan transaksi."
        />
        <SetupNotice />
      </div>
    );
  }

  const balances: Record<string, number> = {};
  let books: Book[] = [];
  const recentTransfers: Array<{ book: string; row: LedgerRow }> = [];
  let broken:
    | { tab: string; rowNumber: number; expected: number; actual: number }
    | null = null;
  let blank: { tab: string; rowNumber: number } | null = null;
  let loadError: PageError | null = null;

  try {
    const deps = getSheetServiceDeps();
    books = (await listBooks(deps)).filter((book) => book.active);
    for (const book of books) {
      const ledger = await deps.ledgers.read(book.tab);
      balances[book.id] = bookBalance(ledger.rows);
      for (const row of ledger.rows) {
        if (row.description.startsWith("Transfer ")) {
          recentTransfers.push({ book: book.name, row });
        }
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
    }
  } catch (error) {
    loadError = toPageError(error);
  }

  recentTransfers.sort((a, b) => {
    if (a.row.date !== b.row.date) return a.row.date < b.row.date ? 1 : -1;
    return b.row.rowNumber - a.row.rowNumber;
  });

  const canTransfer = canWrite && books.length >= 2 && !broken && !blank;

  return (
    <WriteProvider>
      <div className="space-y-4">
        <PageHeader
          title="Transfer"
          description="Satu transfer menulis dua baris: keluar dari buku sumber, masuk ke buku tujuan."
          actions={
            canTransfer && !loadError ? (
              <WriteTrigger label="Buat transfer" />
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
          <KpiRow>
            {books.map((book) => (
              <Kpi
                key={book.id}
                label={book.name}
                value={formatRupiah(balances[book.id] ?? 0)}
                tone={(balances[book.id] ?? 0) < 0 ? "danger" : "default"}
              />
            ))}
          </KpiRow>
        ) : null}

        {canWrite && books.length < 2 && !loadError ? (
          <Alert>
            <Info />
            <AlertTitle>Butuh minimal dua buku aktif</AlertTitle>
            <AlertDescription>
              Tambahkan buku kas lain di{" "}
              <Link href="/buku" className="inline-flex min-h-11 items-center font-medium underline">
                Buku Kas
              </Link>{" "}
              sebelum membuat transfer.
            </AlertDescription>
          </Alert>
        ) : null}

        <Card>
          <CardHeader className="gap-1">
            <CardTitle>Transfer terakhir</CardTitle>
            <CardDescription>
              Setiap transfer muncul sebagai dua baris yang saling terhubung di
              buku sumber dan buku tujuan.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            {recentTransfers.length === 0 ? (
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
              <ul className="divide-y divide-border">
                {recentTransfers.slice(0, 10).map(({ book, row }) => (
                  <li
                    key={`${book}-${row.rowNumber}`}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {row.description}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {row.date ? formatDateID(row.date) : "—"} · {book}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "shrink-0 text-sm font-semibold tabular-nums",
                        row.amountOut > 0
                          ? "text-rose-700"
                          : "text-emerald-700",
                      )}
                    >
                      {row.amountOut > 0
                        ? `-${formatRupiah(row.amountOut)}`
                        : `+${formatRupiah(row.amountIn)}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {canTransfer && !loadError ? (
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
      </div>
    </WriteProvider>
  );
}

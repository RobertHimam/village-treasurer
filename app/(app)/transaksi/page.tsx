import Link from "next/link";
import { AlertTriangle, Info, LayoutList } from "lucide-react";
import { CopyDetailButton } from "@/components/copy-detail-button";
import { EmptyState } from "@/components/shell/empty-state";
import { Kpi, KpiRow } from "@/components/shell/kpi";
import { PageHeader } from "@/components/shell/page-header";
import { Segmented } from "@/components/shell/segmented";
import {
  WriteBanner,
  WritePanel,
  WriteProvider,
  WriteTrigger,
} from "@/components/shell/write-panel";
import { SetupNotice } from "@/components/setup-notice";
import { TransactionBrowser } from "@/components/transactions/transaction-browser";
import { TransactionForm } from "@/components/transactions/transaction-form";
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
import { todayISO } from "@/lib/domain/date";
import { bookBalance, findRowGap } from "@/lib/domain/ledger";
import { formatRupiah } from "@/lib/domain/money";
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

export const dynamic = "force-dynamic";

export default async function TransaksiPage({
  searchParams,
}: {
  searchParams: Promise<{ buku?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const canWrite = user.role === "bendahara";
  const today = todayISO();

  if (!isGoogleConfigured() && !isDemoMode()) {
    return (
      <div className="space-y-4">
        <PageHeader
          id="tour-transaksi-header"
          title="Transaksi"
          description="Catat uang masuk dan keluar per buku kas."
        />
        <SetupNotice />
      </div>
    );
  }

  let books: Book[] = [];
  let selected: Book | null = null;
  let rows: LedgerRow[] = [];
  let broken: { rowNumber: number; expected: number; actual: number } | null =
    null;
  let blankRow: number | null = null;
  let transfers: Record<string, TransferStatus> = {};
  let loadError: PageError | null = null;

  try {
    const deps = getSheetServiceDeps();
    books = await listBooks(deps);
    selected =
      books.find((book) => book.id === params.buku) ??
      books.find((book) => book.active) ??
      books[0] ??
      null;
    if (selected) {
      const ledger = await deps.ledgers.read(selected.tab);
      rows = ledger.rows;
      broken = ledger.broken;
      blankRow = findRowGap(rows);
      transfers = Object.fromEntries(await getTransferStatuses(deps));
    }
  } catch (error) {
    loadError = toPageError(error);
  }

  const orderedRows = [...rows].reverse();
  const blocked = Boolean(broken || blankRow !== null);
  const selectedBalance = bookBalance(rows);
  const moneyIn = rows.reduce((sum, row) => sum + row.amountIn, 0);
  const moneyOut = rows.reduce((sum, row) => sum + row.amountOut, 0);

  return (
    <WriteProvider>
      <div className="space-y-4">
        <PageHeader
          id="tour-transaksi-header"
          title="Transaksi"
          description="Uang masuk dan keluar per buku kas, terbaru di atas."
          actions={
            canWrite && selected?.active && !blocked && !loadError ? (
              <WriteTrigger label="Catat transaksi" />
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

        {books.length > 0 ? (
          <Segmented
            label="Pilih buku kas"
            current={`/transaksi?buku=${selected?.id ?? ""}`}
            options={books.map((book) => ({
              href: `/transaksi?buku=${book.id}`,
              label: book.name,
            }))}
          />
        ) : null}

        {broken ? (
          <Alert variant="destructive">
            <AlertTriangle />
            <AlertTitle>Saldo tidak berurutan</AlertTitle>
            <AlertDescription>
              Baris {broken.rowNumber}: tertulis {formatRupiah(broken.actual)},
              seharusnya {formatRupiah(broken.expected)}. Minta admin atau
              pengurus memperbaiki baris itu di spreadsheet; penulisan diblokir
              sampai beres.
              <CopyDetailButton
                text={`Tab ${selected?.tab ?? ""} baris ${broken.rowNumber}: tertulis ${broken.actual}, seharusnya ${broken.expected}`}
              />
            </AlertDescription>
          </Alert>
        ) : null}

        {blankRow !== null ? (
          <Alert variant="destructive">
            <AlertTriangle />
            <AlertTitle>Ada baris kosong</AlertTitle>
            <AlertDescription>
              Baris {blankRow} kosong. Minta admin atau pengurus menghapus baris
              kosong itu agar saldo berurutan, lalu muat ulang.
              <CopyDetailButton
                text={`Tab ${selected?.tab ?? ""} baris kosong: ${blankRow}`}
              />
            </AlertDescription>
          </Alert>
        ) : null}

        {selected && canWrite && !selected.active ? (
          <Alert>
            <Info />
            <AlertTitle>Buku ini nonaktif</AlertTitle>
            <AlertDescription>
              Aktifkan dulu di Buku Kas untuk mencatat transaksi baru.{" "}
              <Link href="/buku" className="inline-flex min-h-11 items-center font-medium underline">
                Buka Buku Kas
              </Link>
            </AlertDescription>
          </Alert>
        ) : null}

        <WriteBanner />

        {selected ? (
          <KpiRow>
            <Kpi
              label={`Saldo ${selected.name}`}
              value={
                <>
                  {formatRupiah(selectedBalance)}
                  {selectedBalance < 0 ? (
                    <span className="ml-1 text-xs">(minus)</span>
                  ) : null}
                </>
              }
              tone={selectedBalance < 0 ? "danger" : "default"}
            />
            <Kpi label="Jumlah transaksi" value={String(rows.length)} />
            <Kpi label="Total masuk" value={formatRupiah(moneyIn)} tone="positive" />
            <Kpi label="Total keluar" value={formatRupiah(moneyOut)} />
          </KpiRow>
        ) : null}

        {selected ? (
          <Card>
            <CardHeader className="gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>{selected.name}</CardTitle>
                {selected.active ? null : (
                  <Badge variant="secondary">nonaktif</Badge>
                )}
              </div>
              <CardDescription>
                {canWrite
                  ? "Transaksi buatan aplikasi bisa diedit; baris lama hanya baca. Hapus hanya baris terakhir."
                  : "Hanya baca — akun Ketua RT tidak dapat mengubah data."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TransactionBrowser
                rows={orderedRows}
                bookId={selected.id}
                today={today}
                canWrite={canWrite}
                transfers={transfers}
              />
            </CardContent>
          </Card>
        ) : null}

        {!loadError && books.length === 0 ? (
          <Card>
            <EmptyState
              icon={LayoutList}
              title="Belum ada buku kas"
              description="Buat buku pertama, misalnya Kas RT, di halaman Buku Kas."
              action={
                <Button asChild className="min-h-11">
                  <Link href="/buku">Buka Buku Kas</Link>
                </Button>
              }
            />
          </Card>
        ) : null}

        {selected && canWrite && selected.active && !blocked ? (
          <WritePanel
            title="Catat transaksi"
            description={`Buku ${selected.name}. Saldo saat ini ${formatRupiah(
              selectedBalance,
            )}.`}
          >
            <TransactionForm key={selected.id} book={selected} today={today} />
          </WritePanel>
        ) : null}
      </div>
    </WriteProvider>
  );
}

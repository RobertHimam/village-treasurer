import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  LayoutList,
  Plus,
  Wallet,
} from "lucide-react";
import { BookForm } from "@/components/books/book-form";
import { BookCard, BookRow } from "@/components/books/book-row";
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
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { bookBalance } from "@/lib/domain/ledger";
import { formatRupiah } from "@/lib/domain/money";
import type { Book } from "@/lib/domain/types";
import { requireUser } from "@/lib/server/auth";
import { toPageError, type PageError } from "@/lib/server/page-error";
import { isGoogleConfigured } from "@/lib/server/env";
import { isDemoMode } from "@/lib/server/demo";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import { listBooks } from "@/lib/sheets/service";

export const dynamic = "force-dynamic";

export default async function BukuPage() {
  const user = await requireUser();
  const canWrite = user.role === "bendahara";

  if (!isGoogleConfigured() && !isDemoMode()) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Buku Kas"
          description="Daftar tab kas beserta saldo berjalan dan jumlah transaksinya."
        />
        <SetupNotice />
      </div>
    );
  }

  const rows: Array<{ book: Book; balance: number; count: number }> = [];
  let loadError: PageError | null = null;

  try {
    const deps = getSheetServiceDeps();
    const books = await listBooks(deps);
    for (const book of books) {
      const ledger = await deps.ledgers.read(book.tab);
      rows.push({
        book,
        balance: bookBalance(ledger.rows),
        count: ledger.rows.length,
      });
    }
  } catch (error) {
    loadError = toPageError(error);
  }

  const totalBalance = rows.reduce((sum, item) => sum + item.balance, 0);
  const activeCount = rows.filter((item) => item.book.active).length;
  const totalTransactions = rows.reduce((sum, item) => sum + item.count, 0);

  return (
    <WriteProvider>
      <div className="space-y-4">
        <PageHeader
          title="Buku Kas"
          description="Daftar tab kas beserta saldo berjalan dan jumlah transaksinya."
          mobileDescription={`${rows.length} buku · ${activeCount} aktif`}
          actions={
            canWrite && !loadError ? (
              <WriteTrigger label="Tambah buku" mobileLabel="Tambah" />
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
            </AlertDescription>
          </Alert>
        ) : null}

        <WriteBanner />

        {!loadError && rows.length > 0 ? (
          <>
            <div className="hidden sm:block">
              <KpiRow>
                <Kpi
                  tone="dark"
                  label="Total saldo"
                  value={formatRupiah(totalBalance)}
                  hint={`${activeCount} buku aktif`}
                  icon={<Wallet aria-hidden="true" />}
                />
                <Kpi
                  label="Jumlah buku"
                  value={String(rows.length)}
                  hint={`${rows.length - activeCount} nonaktif`}
                  icon={<BookOpen aria-hidden="true" />}
                />
                <Kpi
                  label="Buku aktif"
                  value={String(activeCount)}
                  hint="bisa dipilih transaksi"
                  icon={<CheckCircle2 aria-hidden="true" />}
                />
                <Kpi
                  label="Total transaksi"
                  value={String(totalTransactions)}
                  hint="semua buku"
                  icon={<LayoutList aria-hidden="true" />}
                />
              </KpiRow>
            </div>

            <div className="space-y-3 sm:hidden">
              <div className="rounded-2xl bg-navy p-4 text-white shadow-card">
                <p className="text-[10px] font-semibold tracking-[0.12em] text-white/65 uppercase">
                  Total saldo konsolidasi
                </p>
                <p className="mt-1 text-[1.5rem] leading-tight font-bold tabular-nums">
                  {formatRupiah(totalBalance)}
                </p>
                <p className="mt-1 text-[11px] text-white/60">
                  {activeCount} buku aktif dari {rows.length} buku terdaftar
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Kpi
                  label="Buku aktif"
                  value={String(activeCount)}
                  hint="bisa dipilih"
                  icon={<CheckCircle2 aria-hidden="true" />}
                />
                <Kpi
                  label="Total transaksi"
                  value={String(totalTransactions)}
                  hint="semua buku"
                  icon={<LayoutList aria-hidden="true" />}
                />
              </div>
            </div>
          </>
        ) : null}

        <Card>
          <CardHeader className="gap-1">
            <CardTitle>Daftar buku</CardTitle>
            <CardDescription>
              Buku nonaktif menyimpan riwayat dan saldo, tetapi tidak bisa
              dipilih untuk transaksi baru.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            {rows.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="Belum ada buku kas"
                description="Buat buku pertama, misalnya Kas RT, agar transaksi bisa dicatat."
                action={
                  canWrite ? (
                    <Button asChild variant="outline" className="min-h-11">
                      <Link href="/buku?aksi=baru">
                        <Plus aria-hidden="true" /> Tambah buku
                      </Link>
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <ul className="space-y-2 px-4 pb-1 sm:hidden">
                  {rows.map(({ book, balance, count }, index) => (
                    <BookCard
                      key={book.id}
                      book={book}
                      balance={balance}
                      transactionCount={count}
                      canWrite={canWrite}
                      index={index}
                    />
                  ))}
                </ul>
                <div className="hidden overflow-x-auto sm:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nama</TableHead>
                        <TableHead>Tab</TableHead>
                        <TableHead>Deskripsi</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Saldo</TableHead>
                        <TableHead className="text-right">Transaksi</TableHead>
                        {canWrite ? (
                          <TableHead className="text-right">Aksi</TableHead>
                        ) : null}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map(({ book, balance, count }, index) => (
                        <BookRow
                          key={book.id}
                          book={book}
                          balance={balance}
                          transactionCount={count}
                          canWrite={canWrite}
                          index={index}
                        />
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {canWrite && !loadError ? (
          <WritePanel
            title="Tambah buku kas"
            description="Buku baru langsung siap dipakai untuk mencatat transaksi."
          >
            <BookForm />
          </WritePanel>
        ) : null}
      </div>
    </WriteProvider>
  );
}

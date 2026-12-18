import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { CopyDetailButton } from "@/components/copy-detail-button";
import { PrintButton } from "@/components/dues/print-button";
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
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateID } from "@/lib/domain/date";
import { periodLabel, type Receipt } from "@/lib/domain/dues";
import { formatRupiah } from "@/lib/domain/money";
import { requireUser } from "@/lib/server/auth";
import { isDemoMode } from "@/lib/server/demo";
import { isGoogleConfigured } from "@/lib/server/env";
import { NotFoundError } from "@/lib/server/errors";
import { toPageError, type PageError } from "@/lib/server/page-error";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import { getReceipt } from "@/lib/sheets/service";

export const dynamic = "force-dynamic";

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ kuitansi: string }>;
}) {
  await requireUser();
  const route = await params;
  const number = decodeURIComponent(route.kuitansi);

  if (!isGoogleConfigured() && !isDemoMode()) {
    return (
      <div className="space-y-4">
        <SetupNotice />
      </div>
    );
  }

  let receipt: Receipt | null = null;
  let loadError: PageError | null = null;

  try {
    receipt = await getReceipt(getSheetServiceDeps(), number);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    loadError = toPageError(error);
  }

  if (!receipt) {
    return loadError ? (
      <div className="space-y-4">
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
        <BackButton />
      </div>
    ) : null;
  }

  const { household } = receipt;

  return (
    <div className="space-y-4">
      <header className="page-heading">
        <div>
          <h1>Kuitansi {receipt.number}</h1>
          <p>Penerimaan iuran wajib per periode.</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/iuran">Kembali</Link>
          </Button>
          <PrintButton />
        </div>
      </header>

      <Card>
        <CardHeader className="gap-1">
          <CardTitle className="tabular-nums">{receipt.number}</CardTitle>
          <CardDescription>
            {formatDateID(receipt.date)} · Dicatat oleh {receipt.recordedBy}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-border p-3">
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                KK
              </dt>
              <dd className="mt-1 text-sm font-semibold">
                {household.headName}
              </dd>
              <dd className="text-sm text-muted-foreground">
                Nomor rumah {household.houseNo}
              </dd>
            </div>
            <div className="rounded-md border border-border p-3">
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Tanggal diterima
              </dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums">
                {formatDateID(receipt.date)}
              </dd>
              <dd className="text-sm text-muted-foreground">
                {receipt.periods.length} periode dibayar
              </dd>
            </div>
          </dl>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Periode</TableHead>
                  <TableHead className="text-right">Kas RT</TableHead>
                  <TableHead className="text-right">DANSOS</TableHead>
                  <TableHead className="text-right">17-an</TableHead>
                  <TableHead className="text-right">Nominal</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {receipt.periods.map((period) => (
                  <TableRow key={`${period.year}-${period.month}`}>
                    <TableCell className="font-medium">
                      {periodLabel(period.year, period.month)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {period.rate ? formatRupiah(period.rate.kasRt) : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {period.rate ? formatRupiah(period.rate.dansos) : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {period.rate ? formatRupiah(period.rate.seventeen) : "—"}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatRupiah(period.amount)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={4} className="font-semibold">
                    Total diterima
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatRupiah(receipt.total)}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="stat-tile">
              <p className="stat-label">Kas RT</p>
              <p className="stat-value">{formatRupiah(receipt.split.kasRt)}</p>
            </div>
            <div className="stat-tile">
              <p className="stat-label">DANSOS</p>
              <p className="stat-value">{formatRupiah(receipt.split.dansos)}</p>
            </div>
            <div className="stat-tile">
              <p className="stat-label">17-an</p>
              <p className="stat-value">
                {formatRupiah(receipt.split.seventeen)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-border pt-4 text-sm">
            <div>
              <p className="text-muted-foreground">Penerima</p>
              <p className="font-semibold">{household.headName}</p>
            </div>
            <div className="text-right">
              <p className="text-muted-foreground">Bendahara RT</p>
              <p className="font-semibold">{receipt.recordedBy}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function BackButton() {
  return (
    <Button asChild variant="outline" className="min-h-11">
      <Link href="/iuran">Kembali ke daftar kuitansi</Link>
    </Button>
  );
}

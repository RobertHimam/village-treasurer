import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Info,
  Wallet,
} from "lucide-react";
import { CopyDetailButton } from "@/components/copy-detail-button";
import { PrintButton } from "@/components/dues/print-button";
import { SetupNotice } from "@/components/setup-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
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
      <div className="hidden items-start justify-between gap-3 sm:flex print-hide">
        <div>
          <h1 className="text-[1.625rem] leading-tight font-bold tracking-tight text-ink">
            Kuitansi {receipt.number}
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Penerimaan iuran wajib per periode.
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/iuran">
              <ArrowLeft aria-hidden="true" /> Kembali
            </Link>
          </Button>
          <PrintButton />
        </div>
      </div>

      <div className="flex items-center gap-2 sm:hidden print-hide">
        <Button asChild variant="outline" size="icon" className="rounded-full">
          <Link href="/iuran" aria-label="Kembali ke daftar kuitansi">
            <ArrowLeft aria-hidden="true" />
          </Link>
        </Button>
        <div className="min-w-0">
          <h1 className="text-lg leading-tight font-bold text-ink">Kuitansi</h1>
          <p className="text-[12px] font-semibold text-blue tabular-nums">
            {receipt.number}
          </p>
        </div>
        <div className="ml-auto">
          <PrintButton compact />
        </div>
      </div>

      <article className="receipt-card mx-auto w-full max-w-[760px] space-y-5 rounded-2xl border border-line/80 bg-card p-5 shadow-card sm:p-8 print:border-0 print:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-navy text-white">
              <Wallet className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[14px] font-bold text-ink">Kas RT 31 / RW 06</p>
              <p className="text-[11px] text-muted-foreground">
                Perum Surya Residence · Damarsi, Buduran, Sidoarjo
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-blue uppercase">
              Kuitansi
            </p>
            <p className="text-[1.125rem] font-bold tracking-tight text-ink tabular-nums">
              {receipt.number}
            </p>
            <Badge variant="success" className="mt-1">
              <CheckCircle2 className="size-3" aria-hidden="true" /> Lunas
            </Badge>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-line-soft bg-muted/40 px-3.5 py-3">
            <dt className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
              Diterima dari
            </dt>
            <dd className="mt-1 text-[13px] font-bold text-ink">
              {household.headName}
            </dd>
            <dd className="text-[11px] text-muted-foreground">
              Nomor rumah {household.houseNo}
            </dd>
          </div>
          <div className="rounded-xl border border-line-soft bg-muted/40 px-3.5 py-3">
            <dt className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
              Tanggal diterima
            </dt>
            <dd className="mt-1 text-[13px] font-bold text-ink tabular-nums">
              {formatDateID(receipt.date)}
            </dd>
            <dd className="text-[11px] text-muted-foreground">
              Dicatat oleh {receipt.recordedBy}
            </dd>
          </div>
        </dl>

        <div className="hidden overflow-x-auto sm:block">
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
                  <TableCell className="font-medium text-ink">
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
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatRupiah(period.amount)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <ul className="divide-y divide-line-soft rounded-xl border border-line-soft sm:hidden">
          {receipt.periods.map((period) => (
            <li
              key={`${period.year}-${period.month}`}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5"
            >
              <span className="text-[12px] font-medium text-ink">
                {periodLabel(period.year, period.month)}
              </span>
              <span className="text-[12.5px] font-semibold text-ink tabular-nums">
                {formatRupiah(period.amount)}
              </span>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-[11px] text-muted-foreground tabular-nums">
            Total dibayar · {receipt.periods.length} periode
          </p>
          <p className="text-[1.375rem] font-bold text-ink tabular-nums">
            {formatRupiah(receipt.total)}
          </p>
        </div>

        <p className="text-[11px] text-muted-foreground tabular-nums sm:hidden">
          Kas RT {formatRupiah(receipt.split.kasRt)} · DANSOS{" "}
          {formatRupiah(receipt.split.dansos)} · 17-an{" "}
          {formatRupiah(receipt.split.seventeen)}
        </p>

        <div className="hidden gap-3 sm:grid sm:grid-cols-3">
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

        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-line-soft pt-4 text-[12px]">
          <p className="max-w-xs text-[11px] text-muted-foreground">
            Kuitansi sah — dibuat otomatis oleh aplikasi Kas RT 31.
          </p>
          <div className="text-right">
            <p className="font-semibold text-ink">Bendahara RT 31</p>
            <p className="mt-6 text-[11px] text-muted-foreground">
              Tanda tangan & nama
            </p>
          </div>
        </div>
      </article>

      <div className="mx-auto flex max-w-[760px] items-start gap-2 rounded-xl border border-blue/15 bg-blue-soft px-4 py-3 text-[11.5px] leading-relaxed text-ink-soft sm:hidden print-hide">
        <Info className="mt-0.5 size-4 shrink-0 text-blue" aria-hidden="true" />
        Kuitansi dapat dibuka kembali dari daftar kuitansi kapan saja.
      </div>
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

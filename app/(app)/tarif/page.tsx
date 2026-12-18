import Link from "next/link";
import { AlertTriangle, Percent } from "lucide-react";
import { CopyDetailButton } from "@/components/copy-detail-button";
import { RateForm } from "@/components/rates/rate-form";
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
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateID, todayISO } from "@/lib/domain/date";
import type { Rate } from "@/lib/domain/dues";
import { formatRupiah } from "@/lib/domain/money";
import { requireUser } from "@/lib/server/auth";
import { isDemoMode } from "@/lib/server/demo";
import { isGoogleConfigured } from "@/lib/server/env";
import { toPageError, type PageError } from "@/lib/server/page-error";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import { listRates } from "@/lib/sheets/service";

export const dynamic = "force-dynamic";

export default async function TarifPage() {
  const user = await requireUser();
  const canWrite = user.role === "bendahara";
  const today = todayISO();

  if (!isGoogleConfigured() && !isDemoMode()) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Tarif Iuran"
          description="Satuan iuran wajib per periode, dipecah ke tiga buku kas."
        />
        <SetupNotice />
      </div>
    );
  }

  let rates: Rate[] = [];
  let loadError: PageError | null = null;

  try {
    rates = await listRates(getSheetServiceDeps());
  } catch (error) {
    loadError = toPageError(error);
  }

  const years = [...new Set(rates.map((rate) => rate.year))].sort(
    (a, b) => b - a,
  );
  const latest = [...rates].sort((a, b) =>
    a.effectiveFrom < b.effectiveFrom ? 1 : -1,
  )[0];

  return (
    <WriteProvider>
      <div className="space-y-4">
        <PageHeader
          title="Tarif Iuran"
          description="Tarif lama tidak pernah diubah — tarif baru adalah baris baru dengan tanggal berlaku sendiri."
          actions={
            canWrite && !loadError ? (
              <WriteTrigger label="Tambah tarif" />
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

        <WriteBanner />

        {!loadError ? (
          <KpiRow>
            <Kpi
              label="Tarif berlaku"
              value={latest ? formatRupiah(latest.total) : "—"}
              hint={
                latest
                  ? `sejak ${formatDateID(latest.effectiveFrom)}`
                  : "belum ada tarif"
              }
            />
            <Kpi
              label="Kas RT"
              value={latest ? formatRupiah(latest.kasRt) : "—"}
            />
            <Kpi
              label="DANSOS"
              value={latest ? formatRupiah(latest.dansos) : "—"}
            />
            <Kpi
              label="17-an"
              value={latest ? formatRupiah(latest.seventeen) : "—"}
            />
          </KpiRow>
        ) : null}

        {!canWrite && !loadError ? (
          <p className="text-sm text-muted-foreground">
            Hanya Bendahara yang dapat menambah tarif; akun Ketua RT hanya dapat
            membaca.
          </p>
        ) : null}

        {years.length === 0 && !loadError ? (
          <Card>
            <EmptyState
              icon={Percent}
              title="Belum ada tarif"
              description={`Tambahkan tarif iuran dulu sebelum mencatat pembayaran. Contoh 2026: total ${formatRupiah(
                65000,
              )} = Kas RT ${formatRupiah(57000)} + DANSOS ${formatRupiah(
                5000,
              )} + 17-an ${formatRupiah(3000)}.`}
              action={
                canWrite ? (
                  <Button asChild variant="outline" className="min-h-11">
                    <Link href="/tarif?aksi=baru">Tambah tarif</Link>
                  </Button>
                ) : undefined
              }
            />
          </Card>
        ) : null}

        {years.map((year) => (
          <Card key={year}>
            <CardHeader className="gap-1">
              <CardTitle>Tarif {year}</CardTitle>
              <CardDescription>
                Total = Kas RT + DANSOS + 17-an. Berlaku untuk periode mulai
                tanggal “Berlaku Dari” sampai diganti tarif berikutnya.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              {/* Phone: one stacked block per rate, no horizontal scroll. */}
              <ul className="divide-y divide-border sm:hidden">
                {rates
                  .filter((rate) => rate.year === year)
                  .sort((a, b) =>
                    a.effectiveFrom < b.effectiveFrom
                      ? -1
                      : a.effectiveFrom > b.effectiveFrom
                        ? 1
                        : 0,
                  )
                  .map((rate) => (
                    <li key={rate.id} className="space-y-1 px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium tabular-nums">
                          {formatDateID(rate.effectiveFrom)}
                        </span>
                        <span className="text-sm font-semibold tabular-nums">
                          {formatRupiah(rate.total)}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Kas RT {formatRupiah(rate.kasRt)} · DANSOS{" "}
                        {formatRupiah(rate.dansos)} · 17-an{" "}
                        {formatRupiah(rate.seventeen)}
                      </p>
                    </li>
                  ))}
              </ul>

              <div className="hidden overflow-x-auto sm:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Berlaku Dari</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Kas RT</TableHead>
                      <TableHead className="text-right">DANSOS</TableHead>
                      <TableHead className="text-right">17-an</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rates
                      .filter((rate) => rate.year === year)
                      .sort((a, b) =>
                        a.effectiveFrom < b.effectiveFrom
                          ? -1
                          : a.effectiveFrom > b.effectiveFrom
                            ? 1
                            : 0,
                      )
                      .map((rate) => (
                        <TableRow key={rate.id}>
                          <TableCell className="whitespace-nowrap tabular-nums">
                            {formatDateID(rate.effectiveFrom)}
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatRupiah(rate.total)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatRupiah(rate.kasRt)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatRupiah(rate.dansos)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatRupiah(rate.seventeen)}
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        ))}

        {canWrite && !loadError ? (
          <WritePanel
            title="Tambah tarif"
            description="Tarif lama tidak pernah diubah. Simpan baris baru dengan tanggal berlaku sendiri; periode sebelumnya tetap memakai tarif lamanya."
          >
            <RateForm today={today} />
          </WritePanel>
        ) : null}
      </div>
    </WriteProvider>
  );
}

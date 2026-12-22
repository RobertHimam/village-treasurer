import Link from "next/link";
import {
  AlertTriangle,
  Info,
  Percent,
  ReceiptText,
  TrendingUp,
  UsersRound,
} from "lucide-react";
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
          description="Tarif lama tidak pernah diubah — tarif baru adalah baris baru dengan tanggal berlaku sendiri."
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
          mobileDescription="Tarif lama tidak pernah diubah"
          actions={
            canWrite && !loadError ? (
              <WriteTrigger label="Tambah tarif" mobileLabel="Tambah" />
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

        {!loadError && latest ? (
          <>
            <div className="hidden sm:block">
              <KpiRow>
                <Kpi
                  tone="dark"
                  label="Tarif berlaku"
                  value={formatRupiah(latest.total)}
                  hint={`sejak ${formatDateID(latest.effectiveFrom)}`}
                  icon={<ReceiptText aria-hidden="true" />}
                />
                <Kpi
                  label="Kas RT"
                  value={formatRupiah(latest.kasRt)}
                  hint="per KK per bulan"
                  icon={<UsersRound aria-hidden="true" />}
                />
                <Kpi
                  label="DANSOS"
                  value={formatRupiah(latest.dansos)}
                  icon={<Percent aria-hidden="true" />}
                />
                <Kpi
                  label="17-an"
                  value={formatRupiah(latest.seventeen)}
                  icon={<TrendingUp aria-hidden="true" />}
                />
              </KpiRow>
            </div>

            <div className="rounded-2xl bg-navy p-5 text-white shadow-card sm:hidden">
              <p className="text-[10px] font-semibold tracking-[0.12em] text-white/65 uppercase">
                Tarif berlaku · {latest.year}
              </p>
              <p className="mt-1.5 text-[1.75rem] leading-tight font-bold tabular-nums">
                {formatRupiah(latest.total)}
              </p>
              <p className="mt-1 text-[11px] text-white/60 tabular-nums">
                per KK per bulan · sejak {formatDateID(latest.effectiveFrom)}
              </p>
              <div className="mt-4 grid grid-cols-3 gap-3 border-t border-white/10 pt-3">
                <div>
                  <p className="text-[10px] text-white/55">Kas RT</p>
                  <p className="text-[11.5px] font-semibold tabular-nums">
                    {formatRupiah(latest.kasRt)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-white/55">DANSOS</p>
                  <p className="text-[11.5px] font-semibold tabular-nums">
                    {formatRupiah(latest.dansos)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-white/55">17-an</p>
                  <p className="text-[11.5px] font-semibold tabular-nums">
                    {formatRupiah(latest.seventeen)}
                  </p>
                </div>
              </div>
            </div>
          </>
        ) : null}

        {!canWrite && !loadError ? (
          <p className="text-[12px] text-muted-foreground">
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
            <CardHeader className="hidden gap-1 sm:flex">
              <CardTitle>Tarif {year}</CardTitle>
              <CardDescription>
                Total = Kas RT + DANSOS + 17-an. Berlaku untuk periode mulai
                tanggal “Berlaku Dari” sampai diganti tarif berikutnya.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              {/* Phone: compact rows with the year and effective date. */}
              <ul className="divide-y divide-line-soft px-4 sm:hidden">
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
                    <li key={rate.id} className="space-y-1 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-semibold text-ink tabular-nums">
                          Tarif {rate.year} · {formatDateID(rate.effectiveFrom)}
                        </span>
                        <span className="text-[13px] font-bold text-ink tabular-nums">
                          {formatRupiah(rate.total)}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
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
                          <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                            {formatDateID(rate.effectiveFrom)}
                          </TableCell>
                          <TableCell className="text-right font-bold tabular-nums text-ink">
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

        {!loadError ? (
          <Alert>
            <Info />
            <AlertDescription>
              <span className="hidden sm:inline">
                Tarif lama tidak pernah diubah. Menambah tarif berarti menyimpan
                baris baru dengan tanggal berlaku sendiri; periode sebelumnya
                tetap memakai tarif lamanya.
              </span>
              <span className="sm:hidden">
                Tarif baru = baris baru dengan tanggal berlaku sendiri. Periode
                sebelumnya tetap memakai tarif lamanya.
              </span>
            </AlertDescription>
          </Alert>
        ) : null}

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

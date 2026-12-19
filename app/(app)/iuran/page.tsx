import Link from "next/link";
import { AlertTriangle, ReceiptText } from "lucide-react";
import { CopyDetailButton } from "@/components/copy-detail-button";
import { DuesPaymentForm } from "@/components/dues/dues-payment-form";
import { PendingPayments } from "@/components/dues/pending-payments";
import { ReceiptBrowser } from "@/components/dues/receipt-browser";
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
import { formatDateID, todayISO } from "@/lib/domain/date";
import {
  monthKeyOf,
  periodCode,
  periodKey,
  rateForPeriod,
  resolveRecordingStart,
  RECORDING_START_KEY,
  type Receipt,
} from "@/lib/domain/dues";
import { formatRupiah } from "@/lib/domain/money";
import type { Household } from "@/lib/domain/types";
import { requireUser } from "@/lib/server/auth";
import { isDemoMode } from "@/lib/server/demo";
import { isGoogleConfigured } from "@/lib/server/env";
import { toPageError, type PageError } from "@/lib/server/page-error";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import {
  getArrears,
  listDuesRows,
  listPendingDues,
  listReceipts,
  listRates,
  type DuesRecoveryState,
} from "@/lib/sheets/service";

export const dynamic = "force-dynamic";

export default async function IuranPage({
  searchParams,
}: {
  searchParams: Promise<{ kk?: string }>;
}) {
  const user = await requireUser();
  const canWrite = user.role === "bendahara";
  const params = await searchParams;
  const today = todayISO();
  const currentMonth = today.slice(0, 7);
  const currentYear = Number(today.slice(0, 4));

  if (!isGoogleConfigured() && !isDemoMode()) {
    return (
      <div className="space-y-4">
        <PageHeader
          id="tour-iuran-header"
          title="Iuran"
          description="Terima iuran per periode dan buka kembali kuitansinya."
        />
        <SetupNotice />
      </div>
    );
  }

  let households: Household[] = [];
  let allReceipts: Receipt[] = [];
  let receipts: Receipt[] = [];
  let paidByHousehold: Record<string, string[]> = {};
  let pending: DuesRecoveryState[] = [];
  let arrearsCount = 0;
  const periodOptions: Array<{
    year: number;
    month: number;
    amount: number;
    kasRt: number;
    dansos: number;
    seventeen: number;
  }> = [];
  let hasRates = false;
  let loadError: PageError | null = null;

  try {
    const deps = getSheetServiceDeps();
    const [
      allHouseholds,
      rates,
      rows,
      allReceiptsRaw,
      pendingRaw,
      configured,
      arrears,
    ] = await Promise.all([
      deps.households.list(),
      listRates(deps),
      listDuesRows(deps),
      listReceipts(deps),
      listPendingDues(deps),
      deps.settings.get(RECORDING_START_KEY),
      getArrears(deps, currentYear),
    ]);
    households = allHouseholds;
    allReceipts = allReceiptsRaw;
    pending = pendingRaw;
    arrearsCount = arrears.entries.length;
    receipts = params.kk
      ? allReceiptsRaw.filter((item) => item.household.id === params.kk)
      : allReceiptsRaw;
    hasRates = rates.length > 0;

    paidByHousehold = {};
    for (const row of rows) {
      const list = paidByHousehold[row.householdId] ?? [];
      list.push(periodCode(row.year, row.month));
      paidByHousehold[row.householdId] = list;
    }

    const currentMonthNumber = Number(today.slice(5, 7));
    const startYear = hasRates
      ? Math.min(...rates.map((rate) => rate.year))
      : currentYear;
    const recordingStart = resolveRecordingStart({ configured, today });
    const recordingKey = monthKeyOf(recordingStart);
    for (let year = startYear; year <= currentYear; year += 1) {
      const lastMonth = year === currentYear ? currentMonthNumber : 12;
      for (let month = 1; month <= lastMonth; month += 1) {
        // Do not offer periods whose per-KK history was never recorded.
        if (recordingKey !== null && periodKey(year, month) < recordingKey) {
          continue;
        }
        const rate = rateForPeriod(rates, year, month);
        if (!rate) continue;
        periodOptions.push({
          year,
          month,
          amount: rate.total,
          kasRt: rate.kasRt,
          dansos: rate.dansos,
          seventeen: rate.seventeen,
        });
      }
    }
  } catch (error) {
    loadError = toPageError(error);
  }

  const activeHouseholds = households.filter((item) => item.active);
  // Periods held by an unfinished payment, so the form does not offer them as
  // a fresh payment (the server refuses it anyway).
  const pendingByHousehold: Record<string, string[]> = {};
  for (const item of pending) {
    const list = pendingByHousehold[item.household.id] ?? [];
    list.push(...item.periodCodes);
    pendingByHousehold[item.household.id] = list;
  }

  const thisMonth = allReceipts.filter((receipt) =>
    receipt.date.startsWith(currentMonth),
  );
  const collectedThisMonth = thisMonth.reduce(
    (sum, receipt) => sum + receipt.total,
    0,
  );

  return (
    <WriteProvider>
      <div className="space-y-4">
        <PageHeader
          id="tour-iuran-header"
          title="Iuran"
          description="Terima iuran per periode, satu kuitansi untuk satu pembayaran."
          actions={
            canWrite && hasRates && !loadError ? (
              <WriteTrigger label="Terima iuran" />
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

        {!loadError && !hasRates ? (
          <Alert>
            <AlertTriangle />
            <AlertTitle>Belum ada tarif</AlertTitle>
            <AlertDescription>
              Pembayaran iuran butuh tarif periode.{" "}
              <Link href="/tarif" className="inline-flex min-h-11 items-center font-medium underline">
                Tambahkan tarif dulu
              </Link>
              .
            </AlertDescription>
          </Alert>
        ) : null}

        <KpiRow>
          <Kpi
            label="Terkumpul bulan ini"
            value={formatRupiah(collectedThisMonth)}
            hint={`${thisMonth.length} kuitansi`}
          />
          <Kpi
            label="Jumlah kuitansi"
            value={String(allReceipts.length)}
            hint={
              allReceipts[0]
                ? `terakhir ${formatDateID(allReceipts[0].date)}`
                : "belum ada"
            }
          />
          <Kpi
            label={`KK menunggak ${currentYear}`}
            value={String(arrearsCount)}
            tone={arrearsCount > 0 ? "danger" : "default"}
            hint={
              arrearsCount > 0 ? (
                <Link
                  href="/tunggakan"
                  className="inline-flex min-h-11 items-center underline"
                >
                  Lihat tunggakan
                </Link>
              ) : (
                "semua lunas untuk periode lewat"
              )
            }
          />
          <Kpi
            label="KK aktif"
            value={String(activeHouseholds.length)}
            hint={`dari ${households.length} KK`}
          />
        </KpiRow>

        {canWrite && pending.length > 0 && !loadError ? (
          <PendingPayments payments={pending} />
        ) : null}

        <WriteBanner />

        <Card>
          <CardHeader className="gap-1">
            <CardTitle>Daftar kuitansi</CardTitle>
            <CardDescription>
              Klik nomor kuitansi untuk membukanya kembali.{" "}
              {canWrite
                ? "Gunakan tombol Terima iuran untuk mencatat pembayaran baru."
                : "Akun Ketua RT hanya dapat membaca."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {receipts.length > 0 ? (
              <ReceiptBrowser receipts={receipts} />
            ) : (
              <EmptyState
                icon={ReceiptText}
                title={
                  params.kk
                    ? "KK ini belum punya kuitansi"
                    : "Belum ada kuitansi"
                }
                description={
                  params.kk
                    ? "Pembayaran pertama KK ini akan muncul di sini."
                    : "Pembayaran iuran pertama akan muncul di sini."
                }
                action={
                  params.kk ? (
                    <Button asChild variant="outline" className="min-h-11">
                      <Link href="/iuran">Tampilkan semua</Link>
                    </Button>
                  ) : canWrite && hasRates ? (
                    <Button asChild variant="outline" className="min-h-11">
                      <Link href="/iuran?aksi=baru">Terima iuran</Link>
                    </Button>
                  ) : undefined
                }
              />
            )}
          </CardContent>
        </Card>

        {canWrite && hasRates && !loadError ? (
          <WritePanel
            title="Terima iuran"
            description="Pilih KK, centang periode yang dibayar, lalu pastikan nominalnya sama persis dengan total."
          >
            <DuesPaymentForm
              households={activeHouseholds.map((item) => ({
                id: item.id,
                houseNo: item.houseNo,
                headName: item.headName,
                joinedOn: item.joinedOn,
              }))}
              periods={periodOptions}
              paidByHousehold={paidByHousehold}
              pendingByHousehold={pendingByHousehold}
              today={today}
            />
          </WritePanel>
        ) : null}
      </div>
    </WriteProvider>
  );
}

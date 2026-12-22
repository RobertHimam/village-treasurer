import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarX2,
  CheckCircle2,
  ReceiptText,
  UsersRound,
} from "lucide-react";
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
  MONTH_NAMES_ID,
  monthKeyOf,
  periodCode,
  periodKey,
  rateForPeriod,
  resolveRecordingStart,
  RECORDING_START_KEY,
  type ArrearsEntry,
  type Receipt,
} from "@/lib/domain/dues";
import { formatPercentID, formatRupiah } from "@/lib/domain/money";
import { buildMonthlyRecap } from "@/lib/domain/recap";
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
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

function MonthRecapCard({
  monthName,
  year,
  recap,
  canWrite,
}: {
  monthName: string;
  year: number;
  recap: ReturnType<typeof buildMonthlyRecap>;
  canWrite: boolean;
}) {
  return (
    <Card id="rekap-iuran" className="scroll-mt-6">
      <CardHeader className="gap-1">
        <CardTitle>
          Rekap {monthName} {year}
        </CardTitle>
        <CardDescription>Target vs terkumpul</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!recap.rateAvailable ? (
          <div className="space-y-3 rounded-xl border border-amber/20 bg-amber-soft px-4 py-5 text-center">
            <p className="text-[13px] font-semibold text-amber">
              Belum ada tarif untuk {monthName} {year}
            </p>
            <p className="text-[11.5px] leading-relaxed text-amber/90">
              Rekap target dan selisih belum bisa dihitung tanpa tarif periode
              ini.
            </p>
            {canWrite ? (
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/tarif">Atur tarif</Link>
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <div>
              <p className="text-[2rem] leading-none font-bold tracking-tight text-ink tabular-nums">
                {recap.percentLabel}
              </p>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-blue"
                  style={{ width: `${recap.barPercent}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground tabular-nums">
                {recap.paidHouseholdCount} dari {recap.activeHouseholdCount} KK
                aktif sudah bayar
              </p>
            </div>

            <dl className="divide-y divide-line-soft border-y border-line-soft text-[12px]">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-muted-foreground">Target</dt>
                <dd className="font-semibold text-ink tabular-nums">
                  {formatRupiah(recap.target)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-muted-foreground">Terkumpul</dt>
                <dd className="font-semibold text-emerald tabular-nums">
                  {formatRupiah(recap.collected)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-muted-foreground">Selisih</dt>
                <dd
                  className={cn(
                    "font-semibold tabular-nums",
                    recap.variance < 0 ? "text-rose" : "text-emerald",
                  )}
                >
                  {formatRupiah(recap.variance)}
                </dd>
              </div>
            </dl>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-muted-foreground">
                Pecahan per buku
              </p>
              <dl className="space-y-1.5 text-[11.5px]">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Kas RT</dt>
                  <dd className="font-medium text-ink-soft tabular-nums">
                    {formatRupiah(recap.split.kasRt)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">DANSOS</dt>
                  <dd className="font-medium text-ink-soft tabular-nums">
                    {formatRupiah(recap.split.dansos)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Kas 17-an</dt>
                  <dd className="font-medium text-ink-soft tabular-nums">
                    {formatRupiah(recap.split.seventeen)}
                  </dd>
                </div>
              </dl>
            </div>

            <Link
              href="/laporan"
              className="flex min-h-11 items-center justify-between gap-2 border-t border-line-soft pt-3 text-[12px] font-semibold text-blue hover:underline"
            >
              Buka Laporan
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </>
        )}
      </CardContent>
    </Card>
  );
}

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
  const currentMonthNumber = Number(today.slice(5, 7));
  const currentMonthName = MONTH_NAMES_ID[currentMonthNumber - 1];

  if (!isGoogleConfigured() && !isDemoMode()) {
    return (
      <div className="space-y-4">
        <PageHeader
          id="tour-iuran-header"
          title="Iuran"
          description="Terima iuran per periode, satu kuitansi untuk satu pembayaran."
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
  let unpaidPeriodCount = 0;
  let currentRate: ReturnType<typeof rateForPeriod> = null;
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
    const arrearsEntries: ArrearsEntry[] = arrears.entries;
    arrearsCount = arrearsEntries.length;
    unpaidPeriodCount = arrearsEntries.reduce(
      (sum, entry) => sum + entry.unpaid.length,
      0,
    );
    currentRate = rateForPeriod(rates, currentYear, currentMonthNumber);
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

    const startYear = hasRates
      ? Math.min(...rates.map((rate) => rate.year))
      : currentYear;
    const recordingStart = resolveRecordingStart({ configured, today });
    const recordingKey = monthKeyOf(recordingStart);
    for (let year = startYear; year <= currentYear; year += 1) {
      const lastMonth = year === currentYear ? currentMonthNumber : 12;
      for (let month = 1; month <= lastMonth; month += 1) {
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
  const recap = buildMonthlyRecap({
    receipts: allReceipts,
    activeHouseholdIds: activeHouseholds.map((item) => item.id),
    rate: currentRate,
    monthKey: currentMonth,
  });

  return (
    <WriteProvider resetKey={params.kk ?? "all"}>
      <div className="space-y-4">
        <PageHeader
          id="tour-iuran-header"
          title="Iuran"
          description="Terima iuran per periode, satu kuitansi untuk satu pembayaran."
          mobileDescription="Satu kuitansi untuk satu pembayaran"
          actions={
            canWrite && hasRates && !loadError ? (
              <WriteTrigger label="Terima iuran" mobileLabel="Terima" />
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
              title="Data iuran belum dapat ditampilkan"
              description="Terjadi kendala saat membaca data. Ringkasan, tarif, dan kuitansi disembunyikan agar tidak menampilkan angka nol atau status tarif yang keliru. Muat ulang halaman setelah gangguan selesai."
            />
          </Card>
        ) : (
          <>
        {!loadError && !hasRates ? (
          <Alert variant="warning">
            <AlertTriangle />
            <AlertTitle>Belum ada tarif</AlertTitle>
            <AlertDescription>
              Pembayaran iuran butuh tarif periode.{" "}
              <Link
                href="/tarif"
                className="inline-flex min-h-11 items-center font-semibold text-blue underline"
              >
                Tambahkan tarif dulu
              </Link>
              .
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="hidden sm:block">
          <KpiRow>
            <Kpi
              tone="dark"
              label="Terkumpul bulan ini"
              value={formatRupiah(collectedThisMonth)}
              hint={`${thisMonth.length} kuitansi · ${currentMonthName} ${currentYear}`}
              icon={<ReceiptText aria-hidden="true" />}
            />
            <Kpi
              label="Jumlah kuitansi"
              value={String(allReceipts.length)}
              hint={
                allReceipts[0]
                  ? `terakhir ${formatDateID(allReceipts[0].date)}`
                  : "—"
              }
              icon={<CheckCircle2 aria-hidden="true" />}
            />
            <Kpi
              label={`KK menunggak ${currentYear}`}
              value={String(arrearsCount)}
              hint={`${unpaidPeriodCount} periode belum bayar`}
              tone={arrearsCount > 0 ? "danger" : "default"}
              icon={<CalendarX2 aria-hidden="true" />}
            />
            <Kpi
              label="KK aktif"
              value={String(activeHouseholds.length)}
              hint={`dari ${households.length} KK terdaftar`}
              icon={<UsersRound aria-hidden="true" />}
            />
          </KpiRow>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:hidden">
          <Kpi
            label="Terkumpul bulan ini"
            value={formatRupiah(collectedThisMonth)}
            hint={`${thisMonth.length} kuitansi`}
            tone="positive"
            icon={<ReceiptText aria-hidden="true" />}
          />
          <Kpi
            label="KK menunggak"
            value={String(arrearsCount)}
            hint={`${unpaidPeriodCount} periode`}
            tone="danger"
            icon={<CalendarX2 aria-hidden="true" />}
          />
        </div>

        {canWrite && pending.length > 0 && !loadError ? (
          <PendingPayments payments={pending} />
        ) : null}

        <WriteBanner />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="min-w-0 lg:col-span-2">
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

          <Link
            href="#rekap-iuran"
            className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-blue-soft px-4 py-3 text-[12px] font-semibold text-blue lg:hidden"
          >
            <span>
              {recap.rateAvailable
                ? `Rekap ${currentMonthName}: ${formatPercentID(recap.percent)} target terkumpul`
                : `Rekap ${currentMonthName}: belum ada tarif`}
            </span>
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>

          <div className="min-w-0 lg:col-span-1">
            <MonthRecapCard
              monthName={currentMonthName}
              year={currentYear}
              recap={recap}
              canWrite={canWrite}
            />
          </div>
        </div>

        {canWrite && hasRates && !loadError ? (
          <WritePanel
            title="Terima iuran"
            description="Pilih KK, centang periode, lalu pastikan nominalnya sama persis."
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
          </>
        )}
      </div>
    </WriteProvider>
  );
}

import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  CalendarX2,
  Info,
  Layers,
  Wallet,
} from "lucide-react";
import { CopyDetailButton } from "@/components/copy-detail-button";
import { ArrearsList } from "@/components/dues/arrears-list";
import { Kpi, KpiRow } from "@/components/shell/kpi";
import { PageHeader } from "@/components/shell/page-header";
import { Segmented } from "@/components/shell/segmented";
import { SetupNotice } from "@/components/setup-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import {
  MONTH_NAMES_ID,
  periodLabel,
  type ArrearsView,
  type MatrixCell,
} from "@/lib/domain/dues";
import { formatRupiah } from "@/lib/domain/money";
import { requireUser } from "@/lib/server/auth";
import { isDemoMode } from "@/lib/server/demo";
import { isGoogleConfigured } from "@/lib/server/env";
import { toPageError, type PageError } from "@/lib/server/page-error";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import { getArrears } from "@/lib/sheets/service";

export const dynamic = "force-dynamic";

export default async function TunggakanPage({
  searchParams,
}: {
  searchParams: Promise<{ tahun?: string; tampilan?: string }>;
}) {
  await requireUser();
  const params = await searchParams;
  const today = todayISO();
  const currentYear = Number(today.slice(0, 4));
  const year = /^\d{4}$/.test(params.tahun ?? "")
    ? Number(params.tahun)
    : currentYear;
  const showMatrix = params.tampilan === "matriks";

  if (!isGoogleConfigured() && !isDemoMode()) {
    return (
      <div className="space-y-4">
        <PageHeader
          id="tour-tunggakan-header"
          title="Tunggakan"
          description="Daftar penagihan dan matriks pembayaran per KK. Hanya periode yang sudah lewat yang dihitung."
        />
        <SetupNotice />
      </div>
    );
  }

  let arrears: ArrearsView | null = null;
  let loadError: PageError | null = null;

  try {
    arrears = await getArrears(getSheetServiceDeps(), year);
  } catch (error) {
    loadError = toPageError(error);
  }

  const entries = arrears?.entries ?? [];
  const matrix = arrears?.matrix ?? [];
  const totalArrears = entries.reduce((sum, entry) => sum + entry.total, 0);
  const unpaidCount = entries.reduce(
    (sum, entry) => sum + entry.unpaid.length,
    0,
  );
  const activeCount = matrix.length;
  const oldest = entries[0]?.oldest ?? null;
  const oldestShort = oldest
    ? `${MONTH_NAMES_ID[oldest.month - 1]?.slice(0, 3) ?? oldest.month} ${oldest.year}`
    : "—";
  const years = [currentYear, currentYear - 1, currentYear - 2];
  const view = showMatrix ? "matriks" : "daftar";
  const currentMonthName = MONTH_NAMES_ID[Number(today.slice(5, 7)) - 1];

  return (
    <div className="space-y-4">
      <PageHeader
        id="tour-tunggakan-header"
        title="Tunggakan"
        description="Daftar penagihan dan matriks pembayaran per KK. Hanya periode yang sudah lewat yang dihitung."
        mobileDescription={`Tahun ${year} · hanya periode yang sudah lewat`}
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

      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Pilih tampilan"
          current={
            showMatrix
              ? `/tunggakan?tampilan=matriks&tahun=${year}`
              : `/tunggakan?tahun=${year}`
          }
          options={[
            {
              href: `/tunggakan?tahun=${year}`,
              label: "Daftar",
            },
            {
              href: `/tunggakan?tampilan=matriks&tahun=${year}`,
              label: "Matriks",
            },
          ]}
        />
        <Segmented
          label="Pilih tahun"
          className="ml-auto"
          current={`/tunggakan?tampilan=${view}&tahun=${year}`}
          options={years.map((item) => ({
            href: `/tunggakan?tampilan=${view}&tahun=${item}`,
            label: String(item),
          }))}
        />
      </div>

      {arrears && arrears.missingRates.length > 0 ? (
        <Alert variant="warning">
          <AlertTriangle />
          <AlertTitle>Ada periode tanpa tarif</AlertTitle>
          <AlertDescription>
            {arrears.missingRates
              .map((period) => periodLabel(period.year, period.month))
              .join(", ")}{" "}
            belum punya tarif sehingga belum bisa dihitung.{" "}
            <Link
              href="/tarif"
              className="inline-flex min-h-11 items-center font-semibold text-blue underline"
            >
              Tambahkan tarif
            </Link>
            .
          </AlertDescription>
        </Alert>
      ) : null}

      {!loadError ? (
        <>
          <p className="hidden text-[11px] leading-relaxed text-muted-foreground sm:block">
            Hanya periode yang sudah lewat; periode berjalan (
            {currentMonthName} {currentYear}) baru dihitung setelah bulannya
            selesai. Nilai memakai tarif periode tersebut.
          </p>
          <Alert className="sm:hidden">
            <Info />
            <AlertDescription>
              Periode berjalan baru dihitung setelah bulannya selesai. Nilai
              memakai tarif periode tersebut.
            </AlertDescription>
          </Alert>

          <div className="hidden sm:block">
            <KpiRow>
              <Kpi
                tone="dark"
                label="Total tunggakan"
                value={formatRupiah(totalArrears)}
                hint={`${entries.length} KK menunggak`}
                icon={<Wallet aria-hidden="true" />}
              />
              <Kpi
                label="KK menunggak"
                value={String(entries.length)}
                hint={`dari ${activeCount} KK aktif`}
                tone={entries.length > 0 ? "danger" : "default"}
                icon={<CalendarX2 aria-hidden="true" />}
              />
              <Kpi
                label="Periode belum bayar"
                value={String(unpaidCount)}
                hint="dihitung per bulan"
                icon={<Layers aria-hidden="true" />}
              />
              <Kpi
                label="Batas pencatatan"
                value={
                  arrears?.recordingStartsOn
                    ? formatDateID(arrears.recordingStartsOn)
                    : "—"
                }
                hint="sebelum ini tidak tercatat per KK"
                icon={<CalendarDays aria-hidden="true" />}
              />
            </KpiRow>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:hidden">
            <Kpi
              label="Total tunggakan"
              value={formatRupiah(totalArrears)}
              hint={`${entries.length} KK menunggak`}
              tone="danger"
              icon={<Wallet aria-hidden="true" />}
            />
            <Kpi
              label="Periode belum bayar"
              value={String(unpaidCount)}
              hint={`tertua ${oldestShort}`}
              tone="amber"
              icon={<CalendarX2 aria-hidden="true" />}
            />
          </div>
        </>
      ) : null}

      {arrears && !showMatrix ? (
        <ArrearsList entries={entries} year={year} />
      ) : null}

      {arrears && showMatrix ? (
        <Card>
          <CardHeader className="gap-1">
            <CardTitle>Matriks bayar {year}</CardTitle>
            <CardDescription>
              Satu baris per KK aktif, satu kolom per bulan.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-card">
                  <TableRow>
                    <TableHead className="sticky left-0 z-20 min-w-40 bg-card">
                      KK
                    </TableHead>
                    {MONTH_NAMES_ID.map((month) => (
                      <TableHead
                        key={month}
                        className="w-12 bg-card text-center text-[10px]"
                      >
                        {month.slice(0, 3)}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {matrix.map((row) => (
                    <TableRow key={row.household.id}>
                      <TableCell className="sticky left-0 z-10 bg-card font-medium text-ink">
                        {row.household.houseNo} {row.household.headName}
                      </TableCell>
                      {row.cells.map((cell) => (
                        <TableCell
                          key={cell.month}
                          className="text-center tabular-nums"
                        >
                          <MatrixValue cell={cell} />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
              <li>
                <span className="font-semibold text-emerald">✓</span> lunas
              </li>
              <li>
                <span className="font-semibold text-rose">!</span> menunggak
              </li>
              <li>
                <span className="font-semibold text-amber">?</span> belum ada
                tarif
              </li>
              <li>
                <span className="text-muted-foreground">·</span> tidak tercatat
                per KK
              </li>
              <li>
                <span>–</span> belum jatuh tempo
              </li>
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function MatrixValue({ cell }: { cell: MatrixCell }) {
  if (cell.state === "paid") {
    return (
      <span className="inline-flex size-6 items-center justify-center rounded-md bg-emerald-soft text-[11px] font-semibold text-emerald">
        ✓<span className="sr-only">lunas</span>
      </span>
    );
  }
  if (cell.state === "unpaid") {
    return (
      <span className="inline-flex size-6 items-center justify-center rounded-md bg-rose-soft text-[11px] font-bold text-rose">
        !<span className="sr-only">menunggak</span>
      </span>
    );
  }
  if (cell.state === "unvalued") {
    return (
      <span className="inline-flex size-6 items-center justify-center rounded-md bg-amber-soft text-[11px] font-semibold text-amber">
        ?<span className="sr-only">belum ada tarif</span>
      </span>
    );
  }
  if (cell.state === "not_recorded") {
    return (
      <span
        className="inline-flex size-6 items-center justify-center rounded-md bg-muted text-[11px] text-muted-foreground"
        title="tidak tercatat per KK"
      >
        ·<span className="sr-only">tidak tercatat per KK</span>
      </span>
    );
  }
  return (
    <span className="inline-flex size-6 items-center justify-center rounded-md bg-muted/60 text-[11px] text-muted-foreground">
      –<span className="sr-only">belum jatuh tempo</span>
    </span>
  );
}

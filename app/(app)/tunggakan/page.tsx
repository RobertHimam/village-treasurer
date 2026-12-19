import Link from "next/link";
import { AlertTriangle, CalendarX2 } from "lucide-react";
import { CopyDetailButton } from "@/components/copy-detail-button";
import { EmptyState } from "@/components/shell/empty-state";
import { Kpi, KpiRow } from "@/components/shell/kpi";
import { PageHeader } from "@/components/shell/page-header";
import { Segmented } from "@/components/shell/segmented";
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
          description="Iuran wajib yang belum dibayar per KK dan per bulan."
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
  const years = [currentYear, currentYear - 1, currentYear - 2];
  const view = showMatrix ? "matriks" : "daftar";

  return (
    <div className="space-y-4">
      <PageHeader
        id="tour-tunggakan-header"
        title="Tunggakan"
        description="Daftar penagihan dan matriks pembayaran per KK. Hanya periode yang sudah lewat yang dihitung."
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
              label: "Daftar tunggakan",
            },
            {
              href: `/tunggakan?tampilan=matriks&tahun=${year}`,
              label: "Matriks bayar",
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
            <Link href="/tarif" className="inline-flex min-h-11 items-center font-medium underline">
              Tambahkan tarif
            </Link>
            .
          </AlertDescription>
        </Alert>
      ) : null}

      {!loadError ? (
        <KpiRow>
          <Kpi label="KK menunggak" value={String(entries.length)} />
          <Kpi
            label={`Total tunggakan ${year}`}
            value={formatRupiah(totalArrears)}
            tone={totalArrears > 0 ? "danger" : "default"}
          />
          <Kpi label="Periode belum bayar" value={String(unpaidCount)} />
          <Kpi
            label="Batas pencatatan"
            value={
              arrears?.recordingStartsOn
                ? formatDateID(arrears.recordingStartsOn)
                : "—"
            }
            hint="sebelum ini tidak tercatat per KK"
          />
        </KpiRow>
      ) : null}

      {!loadError ? (
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          Hanya periode yang sudah lewat; periode berjalan (
          {MONTH_NAMES_ID[Number(today.slice(5, 7)) - 1]} {currentYear}) baru
          dihitung setelah bulannya selesai. Nilai memakai tarif periode
          tersebut.
        </p>
      ) : null}

      {arrears && !showMatrix ? (
        <Card>
          <CardHeader className="gap-1">
            <CardTitle>Daftar tunggakan {year}</CardTitle>
            <CardDescription>
              Diurutkan dari periode tertunggak paling lama.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            {entries.length > 0 ? (
              <>
                {/* Phone: stacked rows, no horizontal scroll. */}
                <ul className="divide-y divide-border sm:hidden">
                  {entries.map((entry) => (
                    <li
                      key={entry.household.id}
                      className="flex items-start justify-between gap-3 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {entry.household.houseNo} —{" "}
                          {entry.household.headName}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {entry.unpaid.length} periode
                          {entry.oldest
                            ? ` · tertua ${periodLabel(
                                entry.oldest.year,
                                entry.oldest.month,
                              )}`
                            : ""}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold text-destructive tabular-nums">
                        {formatRupiah(entry.total)}
                      </p>
                    </li>
                  ))}
                </ul>

                <div className="hidden overflow-x-auto sm:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>No Rumah</TableHead>
                        <TableHead>KK</TableHead>
                        <TableHead className="text-right">
                          Periode belum bayar
                        </TableHead>
                        <TableHead>Periode tertua</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {entries.map((entry) => (
                        <TableRow key={entry.household.id}>
                          <TableCell className="tabular-nums">
                            {entry.household.houseNo}
                          </TableCell>
                          <TableCell className="font-medium">
                            {entry.household.headName}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {entry.unpaid.length}
                          </TableCell>
                          <TableCell className="whitespace-nowrap tabular-nums">
                            {entry.oldest
                              ? periodLabel(
                                  entry.oldest.year,
                                  entry.oldest.month,
                                )
                              : "—"}
                          </TableCell>
                          <TableCell className="text-right font-medium whitespace-nowrap tabular-nums">
                            {formatRupiah(entry.total)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            ) : (
              <EmptyState
                icon={CalendarX2}
                title="Tidak ada tunggakan"
                description="Semua KK aktif sudah lunas untuk periode yang lewat."
                action={
                  <Button asChild variant="outline" className="min-h-11">
                    <Link href="/iuran">Buka Iuran</Link>
                  </Button>
                }
              />
            )}
          </CardContent>
        </Card>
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
                        className="w-12 bg-card text-center text-xs"
                      >
                        {month.slice(0, 3)}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {matrix.map((row) => (
                    <TableRow key={row.household.id}>
                      <TableCell className="sticky left-0 z-10 bg-card">
                        <span className="font-medium">
                          {row.household.houseNo} {row.household.headName}
                        </span>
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

            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <li>
                <span className="text-primary">✓</span> lunas
              </li>
              <li>
                <span className="text-destructive">!</span> menunggak
              </li>
              <li>
                <span>?</span> belum ada tarif
              </li>
              <li>
                <span className="text-muted-foreground/70">·</span> tidak
                tercatat per KK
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
      <span className="text-primary">
        ✓<span className="sr-only">lunas</span>
      </span>
    );
  }
  if (cell.state === "unpaid") {
    return (
      <span className="font-semibold text-destructive">
        !<span className="sr-only">menunggak</span>
      </span>
    );
  }
  if (cell.state === "unvalued") {
    return (
      <span className="text-muted-foreground">
        ?<span className="sr-only">belum ada tarif</span>
      </span>
    );
  }
  if (cell.state === "not_recorded") {
    return (
      <span className="text-muted-foreground/70" title="tidak tercatat per KK">
        ·
        <span className="sr-only">tidak tercatat per KK</span>
      </span>
    );
  }
  return (
    <span className="text-muted-foreground">
      –<span className="sr-only">belum jatuh tempo</span>
    </span>
  );
}

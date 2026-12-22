import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  CalendarX2,
  Info,
} from "lucide-react";
import { CopyDetailButton } from "@/components/copy-detail-button";
import { EmptyState } from "@/components/shell/empty-state";
import { Kpi, KpiRow } from "@/components/shell/kpi";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateID } from "@/lib/domain/date";
import { periodLabel } from "@/lib/domain/dues";
import { formatRupiah } from "@/lib/domain/money";
import type {
  ArrearsReport,
  CashBookReport,
  ConsolidationReport,
  MonthlyRecapReport,
  MonthlyRecapRow,
  ReportData,
} from "@/lib/domain/reports";

const NO_DATA = "tidak ada data";
const EMPTY = "—";

function LedgerIntegrityAlerts({
  broken,
  blankRow,
  tab,
}: {
  broken: CashBookReport["broken"];
  blankRow: number | null;
  tab: string;
}) {
  return (
    <>
      {broken ? (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>Saldo tidak berurutan</AlertTitle>
          <AlertDescription>
            Baris {broken.rowNumber}: tertulis {formatRupiah(broken.actual)},
            seharusnya {formatRupiah(broken.expected)}. Minta admin atau
            pengurus memperbaiki baris itu di spreadsheet; PDF laporan tidak
            dapat diunduh sampai data beres.
            <CopyDetailButton
              text={`Tab ${tab} baris ${broken.rowNumber}: tertulis ${broken.actual}, seharusnya ${broken.expected}`}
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
            kosong itu agar saldo berurutan, lalu muat ulang. PDF laporan tidak
            dapat diunduh sampai data beres.
            <CopyDetailButton
              text={`Tab ${tab} baris kosong: ${blankRow}`}
            />
          </AlertDescription>
        </Alert>
      ) : null}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Buku Kas                                                                   */
/* -------------------------------------------------------------------------- */

export function CashBookReportView({ report }: { report: CashBookReport }) {
  const book = report.book;
  if (!book) {
    return (
      <Card>
        <EmptyState
          icon={BookOpen}
          title="Belum ada buku kas"
          description="Buat buku pertama, misalnya Kas RT, di halaman Buku Kas."
          action={
            <Button asChild className="min-h-11">
              <Link href="/buku">Buka Buku Kas</Link>
            </Button>
          }
        />
      </Card>
    );
  }

  const openingDate = formatDateID(report.period.from);
  const inCount = report.transactions.filter((row) => row.amountIn !== 0).length;
  const outCount = report.transactions.filter((row) => row.amountOut !== 0).length;
  const rowCount = report.transactions.length + 1;
  return (
    <div className="space-y-4">
      <LedgerIntegrityAlerts
        broken={report.broken}
        blankRow={report.blankRow}
        tab={book.tab}
      />

      <KpiRow>
        <Kpi
          label="Saldo Awal"
          value={formatRupiah(report.openingBalance)}
          hint={`per ${openingDate}`}
        />
        <Kpi
          label="Total Masuk"
          value={formatRupiah(report.totalIn)}
          hint={`${inCount} transaksi masuk`}
          tone="positive"
        />
        <Kpi
          label="Total Keluar"
          value={formatRupiah(report.totalOut)}
          hint={`${outCount} transaksi pengeluaran`}
          tone="danger"
        />
        <Kpi
          tone="dark"
          label="Saldo Akhir"
          value={formatRupiah(report.closingBalance)}
          hint={`per ${formatDateID(report.period.to)}`}
        />
      </KpiRow>

      {!report.hasTransactions ? (
        <Alert>
          <Info />
          <AlertTitle>Tidak ada transaksi</AlertTitle>
          <AlertDescription>
            Tidak ada transaksi pada periode ini. Saldo awal tetap ditampilkan.
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader className="gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base leading-tight font-semibold tracking-tight">
              {book.name}
            </h3>
            {book.active ? null : <Badge variant="secondary">nonaktif</Badge>}
            <span className="ml-auto text-[11px] text-muted-foreground tabular-nums">
              {rowCount} baris
            </span>
          </div>
          <CardDescription>
            Baris Saldo Awal memakai saldo sebelum {openingDate}.{" "}
            <span className="hidden sm:inline">
              Bila tabel terpotong, geser ke samping.
            </span>
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          {/* Phone: stacked cards, no horizontal scroll (ADR 0018). */}
          <ul className="divide-y divide-border sm:hidden">
            <li className="flex items-start justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium">Saldo Awal</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {openingDate}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-xs text-muted-foreground">Saldo</p>
                <p className="text-sm font-semibold tabular-nums">
                  {formatRupiah(report.openingBalance)}
                </p>
              </div>
            </li>
            {report.transactions.map((row) => (
              <li
                key={row.rowNumber}
                className="flex items-start justify-between gap-3 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {row.date ? formatDateID(row.date) : "—"}
                  </p>
                  <p className="text-[12.5px] font-medium break-words text-ink">
                    {row.description || "—"}
                  </p>
                  <p className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] font-medium tabular-nums">
                    {row.amountIn !== 0 ? (
                      <span className="text-emerald">
                        +{formatRupiah(row.amountIn)}
                      </span>
                    ) : null}
                    {row.amountOut !== 0 ? (
                      <span className="text-rose">
                        -{formatRupiah(row.amountOut)}
                      </span>
                    ) : null}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs text-muted-foreground">Saldo</p>
                  <p className="text-sm font-semibold tabular-nums">
                    {formatRupiah(row.balance)}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto sm:block">
            <Table>
              <TableCaption className="sr-only">
                Buku kas {book.name} periode {report.period.label}
              </TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Nama Kegiatan</TableHead>
                  <TableHead className="text-right">Pemasukan</TableHead>
                  <TableHead className="text-right">Pengeluaran</TableHead>
                  <TableHead className="text-right">Saldo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow className="bg-muted/50 font-medium">
                  <TableCell className="tabular-nums">{openingDate}</TableCell>
                  <th scope="row" className="p-2 align-middle whitespace-nowrap">
                    Saldo Awal
                  </th>
                  <TableCell className="text-right tabular-nums">—</TableCell>
                  <TableCell className="text-right tabular-nums">—</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatRupiah(report.openingBalance)}
                  </TableCell>
                </TableRow>
                {report.transactions.map((row) => (
                  <TableRow key={row.rowNumber}>
                    <TableCell className="tabular-nums">
                      {row.date ? formatDateID(row.date) : "—"}
                    </TableCell>
                    <th
                      scope="row"
                      className="p-2 align-middle font-medium whitespace-nowrap"
                    >
                      {row.description || "—"}
                    </th>
                    <TableCell className="text-right tabular-nums">
                      {row.amountIn !== 0 ? formatRupiah(row.amountIn) : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.amountOut !== 0 ? formatRupiah(row.amountOut) : "—"}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatRupiah(row.balance)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Rekap Iuran Bulanan                                                        */
/* -------------------------------------------------------------------------- */

function recapValue(
  row: MonthlyRecapRow,
  value: number | null,
  format = true,
): string {
  if (row.missingData) return NO_DATA;
  if (value === null) return EMPTY;
  return format ? formatRupiah(value) : String(value);
}

export function RecapReportView({ report }: { report: MonthlyRecapReport }) {
  const missingRateLabel = report.missingRatePeriods
    .map((period) => periodLabel(period.year, period.month))
    .join(", ");
  const missingLegacyLabel = report.missingLegacyPeriods
    .map((period) => periodLabel(period.year, period.month))
    .join(", ");

  return (
    <div className="space-y-4">
      {report.missingRatePeriods.length > 0 ? (
        <Alert variant="warning">
          <AlertTriangle />
          <AlertTitle>Ada periode tanpa tarif</AlertTitle>
          <AlertDescription>
            {missingRateLabel} belum punya tarif sehingga target dan selisih
            dikosongkan. Angka terkumpul tetap ditampilkan bila ada.
          </AlertDescription>
        </Alert>
      ) : null}

      {report.missingLegacyPeriods.length > 0 ? (
        <Alert variant="warning">
          <AlertTriangle />
          <AlertTitle>Tidak ada data REKAP_LEGACY</AlertTitle>
          <AlertDescription>
            {missingLegacyLabel} belum punya baris di REKAP_LEGACY, sehingga
            ditampilkan sebagai &ldquo;tidak ada data&rdquo;, bukan Rp 0.
          </AlertDescription>
        </Alert>
      ) : null}

      <p className="text-xs text-muted-foreground">
        Sumber tiap bulan mengikuti batas mulai catat per KK (
        {formatDateID(report.recordingStartsOn)}): bulan sebelum batas dari
        REKAP_LEGACY, bulan sejak batas dari IURAN. Target ={" "}
        {report.activeHouseholds} KK aktif × tarif bulan.{" "}
        <span className="hidden sm:inline">
          Bila tabel terpotong, geser ke samping.
        </span>
      </p>

      <Card>
        <CardContent className="px-0">
          <ul className="divide-y divide-border sm:hidden">
            {report.rows.map((row) => (
              <li
                key={`${row.year}-${row.month}`}
                className="space-y-2 px-3 py-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">
                    <span className="sr-only">Bulan: </span>
                    {periodLabel(row.year, row.month)}
                  </p>
                  <Badge
                    variant={
                      row.source === "REKAP_LEGACY" ? "secondary" : "outline"
                    }
                  >
                    <span className="sr-only">Sumber: </span>
                    {row.source}
                  </Badge>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  <dt className="text-muted-foreground">Jumlah KK Bayar</dt>
                  <dd className="text-right font-medium tabular-nums">
                    {recapValue(row, row.payerCount, false)}
                  </dd>
                  <dt className="text-muted-foreground">Target</dt>
                  <dd className="text-right font-medium tabular-nums">
                    {recapValue(row, row.target)}
                  </dd>
                  <dt className="text-muted-foreground">Terkumpul</dt>
                  <dd className="text-right font-medium tabular-nums">
                    {recapValue(row, row.collected)}
                  </dd>
                  <dt className="text-muted-foreground">Selisih</dt>
                  <dd className="text-right font-medium tabular-nums">
                    {recapValue(row, row.variance)}
                  </dd>
                  <dt className="text-muted-foreground">Kas RT</dt>
                  <dd className="text-right font-medium tabular-nums">
                    {recapValue(row, row.kasRt)}
                  </dd>
                  <dt className="text-muted-foreground">DANSOS</dt>
                  <dd className="text-right font-medium tabular-nums">
                    {recapValue(row, row.dansos)}
                  </dd>
                  <dt className="text-muted-foreground">17-an</dt>
                  <dd className="text-right font-medium tabular-nums">
                    {recapValue(row, row.seventeen)}
                  </dd>
                </dl>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto sm:block">
            <Table>
              <TableCaption className="sr-only">
                Rekap iuran bulanan periode {report.period.label}
              </TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>Bulan</TableHead>
                  <TableHead>Sumber</TableHead>
                  <TableHead className="text-right">Jumlah KK Bayar</TableHead>
                  <TableHead className="text-right">Target</TableHead>
                  <TableHead className="text-right">Terkumpul</TableHead>
                  <TableHead className="text-right">Selisih</TableHead>
                  <TableHead className="text-right">Kas RT</TableHead>
                  <TableHead className="text-right">DANSOS</TableHead>
                  <TableHead className="text-right">17-an</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.rows.map((row) => (
                  <TableRow key={`${row.year}-${row.month}`}>
                    <th
                      scope="row"
                      className="p-2 align-middle font-medium whitespace-nowrap"
                    >
                      {periodLabel(row.year, row.month)}
                    </th>
                    <TableCell>
                      <Badge
                        variant={
                          row.source === "REKAP_LEGACY"
                            ? "secondary"
                            : "outline"
                        }
                      >
                        {row.source}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {recapValue(row, row.payerCount, false)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {recapValue(row, row.target)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {recapValue(row, row.collected)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {recapValue(row, row.variance)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {recapValue(row, row.kasRt)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {recapValue(row, row.dansos)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {recapValue(row, row.seventeen)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Tunggakan                                                                  */
/* -------------------------------------------------------------------------- */

export function ArrearsReportView({ report }: { report: ArrearsReport }) {
  const entries = report.entries;
  return (
    <div className="space-y-4">
      {report.missingRates.length > 0 ? (
        <Alert variant="warning">
          <AlertTriangle />
          <AlertTitle>Ada periode tanpa tarif</AlertTitle>
          <AlertDescription>
            {report.missingRates
              .map((period) => periodLabel(period.year, period.month))
              .join(", ")}{" "}
            belum punya tarif sehingga belum bisa dihitung.
          </AlertDescription>
        </Alert>
      ) : null}

      <KpiRow>
        <Kpi
          label="Total Tunggakan"
          value={formatRupiah(report.totalArrears)}
          tone={report.totalArrears > 0 ? "danger" : "default"}
        />
        <Kpi label="Jumlah KK Menunggak" value={String(entries.length)} />
        <Kpi
          label="Jumlah Periode Belum Bayar"
          value={String(report.unpaidCount)}
        />
        <Kpi
          label="Batas Pencatatan"
          value={
            report.recordingStartsOn
              ? formatDateID(report.recordingStartsOn)
              : EMPTY
          }
          hint="sebelum ini tidak tercatat per KK"
        />
      </KpiRow>

      <p className="text-xs text-muted-foreground">
        Tahun laporan {report.year} diambil dari tanggal akhir periode (
        {formatDateID(report.period.to)}). Hanya periode yang sudah lewat yang
        dihitung; periode berjalan baru dihitung setelah bulannya selesai.
      </p>

      <Card>
        <CardHeader className="gap-1">
          <h3 className="text-base leading-tight font-semibold tracking-tight">
            Daftar tunggakan {report.year}
          </h3>
          <CardDescription>
            Diurutkan dari periode tertunggak paling lama.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          {entries.length > 0 ? (
            <>
              <ul className="divide-y divide-border sm:hidden">
                {entries.map((entry) => (
                  <li
                    key={entry.household.id}
                    className="flex items-start justify-between gap-3 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {entry.household.houseNo} — {entry.household.headName}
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
                    <div className="shrink-0 text-right">
                      <p className="text-xs text-muted-foreground">Total</p>
                      <p className="text-sm font-semibold text-rose tabular-nums">
                        {formatRupiah(entry.total)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="hidden overflow-x-auto sm:block">
                <Table>
                  <TableCaption className="sr-only">
                    Daftar tunggakan tahun {report.year} periode{" "}
                    {report.period.label}
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>No Rumah</TableHead>
                      <TableHead>KK</TableHead>
                      <TableHead className="text-right">
                        Periode Belum Bayar
                      </TableHead>
                      <TableHead>Periode Tertua</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {entries.map((entry) => (
                      <TableRow key={entry.household.id}>
                        <TableCell className="tabular-nums">
                          {entry.household.houseNo}
                        </TableCell>
                        <th
                          scope="row"
                          className="p-2 align-middle font-medium whitespace-nowrap"
                        >
                          {entry.household.headName}
                        </th>
                        <TableCell className="text-right tabular-nums">
                          {entry.unpaid.length}
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">
                          {entry.oldest
                            ? periodLabel(
                                entry.oldest.year,
                                entry.oldest.month,
                              )
                            : EMPTY}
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
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Konsolidasi                                                                */
/* -------------------------------------------------------------------------- */

export function ConsolidationReportView({
  report,
}: {
  report: ConsolidationReport;
}) {
  const asOfLabel = formatDateID(report.asOf);
  const activeCount = report.rows.filter((row) => row.book.active).length;
  return (
    <div className="space-y-4">
      {report.rows.map((row) => (
        <LedgerIntegrityAlerts
          key={row.book.id}
          broken={row.broken}
          blankRow={row.blankRow}
          tab={row.book.tab}
        />
      ))}

      <p className="text-sm text-muted-foreground">
        Posisi saldo per{" "}
        <strong className="font-semibold text-foreground">{asOfLabel}</strong>{" "}
        (tanggal akhir periode), bukan posisi hari ini.
      </p>

      {report.rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={BookOpen}
            title="Belum ada buku kas"
            description="Total saldo konsolidasi Rp 0 karena belum ada buku kas."
            action={
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/buku">Buka Buku Kas</Link>
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <KpiRow>
            <Kpi
              label="Total Saldo Konsolidasi"
              value={formatRupiah(report.total)}
              hint={`per ${asOfLabel}`}
              tone={report.total < 0 ? "danger" : "default"}
            />
            <Kpi label="Tanggal acuan" value={asOfLabel} />
            <Kpi label="Jumlah buku" value={String(report.rows.length)} />
            <Kpi label="Buku aktif" value={String(activeCount)} />
          </KpiRow>

          <Card>
            <CardHeader className="gap-1">
              <h3 className="text-base leading-tight font-semibold tracking-tight">
                Saldo per {asOfLabel}
              </h3>
              <CardDescription>
                Saldo dihitung dari baris ledger terakhir sampai dengan tanggal
                acuan; Rp 0 bila belum ada baris.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              <ul className="divide-y divide-border sm:hidden">
                {report.rows.map((row) => (
                  <li
                    key={row.book.id}
                    className="flex items-start justify-between gap-3 px-3 py-2.5"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p className="text-sm font-medium">{row.book.name}</p>
                      {row.book.active ? null : (
                        <Badge variant="secondary">nonaktif</Badge>
                      )}
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums">
                      {formatRupiah(row.balance)}
                    </p>
                  </li>
                ))}
                <li className="flex items-start justify-between gap-3 bg-muted/50 px-4 py-3">
                  <p className="text-sm font-semibold">
                    Total Saldo Konsolidasi
                  </p>
                  <p className="shrink-0 text-sm font-semibold tabular-nums">
                    {formatRupiah(report.total)}
                  </p>
                </li>
              </ul>

              <div className="hidden overflow-x-auto sm:block">
                <Table>
                  <TableCaption className="sr-only">
                    Saldo tiap buku kas per {asOfLabel}
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Buku Kas</TableHead>
                      <TableHead className="text-right">
                        Saldo per {asOfLabel}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.rows.map((row) => (
                      <TableRow key={row.book.id}>
                        <th
                          scope="row"
                          className="p-2 align-middle font-medium whitespace-nowrap"
                        >
                          <span className="inline-flex flex-wrap items-center gap-2">
                            {row.book.name}
                            {row.book.active ? null : (
                              <Badge variant="secondary">nonaktif</Badge>
                            )}
                          </span>
                        </th>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatRupiah(row.balance)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <th
                        scope="row"
                        className="p-2 align-middle font-semibold whitespace-nowrap"
                      >
                        Total Saldo Konsolidasi
                      </th>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatRupiah(report.total)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

export function ReportView({ report }: { report: ReportData }) {
  if (report.kind === "buku-kas") {
    return <CashBookReportView report={report} />;
  }
  if (report.kind === "rekap-iuran") {
    return <RecapReportView report={report} />;
  }
  if (report.kind === "tunggakan") {
    return <ArrearsReportView report={report} />;
  }
  return <ConsolidationReportView report={report} />;
}

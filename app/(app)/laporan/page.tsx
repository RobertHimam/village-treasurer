import { AlertTriangle, Info, ShieldCheck } from "lucide-react";
import { CopyDetailButton } from "@/components/copy-detail-button";
import { ReportDownloadButton } from "@/components/reports/report-download-button";
import { ReportView } from "@/components/reports/report-views";
import { PageHeader } from "@/components/shell/page-header";
import { Segmented } from "@/components/shell/segmented";
import { SetupNotice } from "@/components/setup-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatDateID } from "@/lib/domain/date";
import { MONTH_NAMES_ID } from "@/lib/domain/dues";
import {
  REPORT_PERIOD_MODES,
  REPORT_TABS,
  periodModeLabel,
  reportPageHref,
  reportPdfBlockReason,
  reportPdfHref,
  switchReportPeriodMode,
  type RawReportParams,
  type ReportPeriod,
} from "@/lib/domain/reports";
import { requireUser } from "@/lib/server/auth";
import { isDemoMode } from "@/lib/server/demo";
import { isGoogleConfigured } from "@/lib/server/env";
import { toPageError, type PageError } from "@/lib/server/page-error";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import { getReportData, type ReportPageData } from "@/lib/sheets/service";

export const dynamic = "force-dynamic";

function reportHeading(data: ReportPageData): string {
  const { report } = data;
  if (report.kind === "buku-kas") {
    return report.book ? `Buku Kas — ${report.book.name}` : "Buku Kas";
  }
  if (report.kind === "rekap-iuran") return "Rekap Iuran Bulanan";
  if (report.kind === "tunggakan") return `Tunggakan tahun ${report.year}`;
  return `Konsolidasi per ${formatDateID(report.asOf)}`;
}

function PeriodFields({
  period,
  idPrefix = "",
}: {
  period: ReportPeriod;
  idPrefix?: string;
}) {
  if (period.mode === "tahunan") {
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <label
          htmlFor={`${idPrefix}laporan-tahun`}
          className="text-[11px] font-semibold text-muted-foreground"
        >
          Tahun
        </label>
        <Input
          id={`${idPrefix}laporan-tahun`}
          name="tahun"
          type="number"
          inputMode="numeric"
          min={2000}
          max={2100}
          defaultValue={period.year}
          className="w-full sm:w-28"
        />
      </div>
    );
  }
  if (period.mode === "bulanan") {
    return (
      <>
        <div className="flex min-w-0 flex-col gap-1">
          <label
            htmlFor={`${idPrefix}laporan-bulan`}
            className="text-[11px] font-semibold text-muted-foreground"
          >
            Bulan
          </label>
          <Select
            id={`${idPrefix}laporan-bulan`}
            name="bulan"
            defaultValue={period.month}
            className="w-full sm:w-40"
          >
            {MONTH_NAMES_ID.map((name, index) => (
              <option key={name} value={index + 1}>
                {name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <label
            htmlFor={`${idPrefix}laporan-tahun`}
            className="text-[11px] font-semibold text-muted-foreground"
          >
            Tahun
          </label>
          <Input
            id={`${idPrefix}laporan-tahun`}
            name="tahun"
            type="number"
            inputMode="numeric"
            min={2000}
            max={2100}
            defaultValue={period.year}
            className="w-full sm:w-28"
          />
        </div>
      </>
    );
  }
  return (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        <label
          htmlFor={`${idPrefix}laporan-dari`}
          className="text-[11px] font-semibold text-muted-foreground"
        >
          Dari tanggal
        </label>
        <Input
          id={`${idPrefix}laporan-dari`}
          name="dari"
          type="date"
          defaultValue={period.from}
          className="w-full sm:w-40"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <label
          htmlFor={`${idPrefix}laporan-sampai`}
          className="text-[11px] font-semibold text-muted-foreground"
        >
          Sampai tanggal
        </label>
        <Input
          id={`${idPrefix}laporan-sampai`}
          name="sampai"
          type="date"
          defaultValue={period.to}
          className="w-full sm:w-40"
        />
      </div>
    </>
  );
}

function FilterControls({
  data,
  currentHref,
  idPrefix = "",
}: {
  data: ReportPageData;
  currentHref: string;
  idPrefix?: string;
}) {
  const { query, books, selectedBook } = data;
  const { period } = query;
  const showBookPicker = query.report === "buku-kas" && books.length > 0;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Segmented
          label="Pilih mode periode"
          current={currentHref}
          options={REPORT_PERIOD_MODES.map((mode) => ({
            href: reportPageHref({
              report: query.report,
              period: switchReportPeriodMode(period, mode),
              bookId: query.bookId,
            }),
            label: periodModeLabel(mode),
          }))}
        />
        <form
          method="get"
          action="/laporan"
          className="flex flex-wrap items-end gap-2"
        >
          <input type="hidden" name="laporan" value={query.report} />
          <input type="hidden" name="periode" value={period.mode} />
          {query.bookId ? (
            <input type="hidden" name="buku" value={query.bookId} />
          ) : null}
          <PeriodFields period={period} idPrefix={idPrefix} />
          <Button type="submit" variant="outline" className="min-h-11">
            Terapkan
          </Button>
        </form>
      </div>

      {showBookPicker ? (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-muted-foreground">
            Buku kas
          </p>
          <Segmented
            label="Pilih buku kas"
            current={currentHref}
            options={books.map((book) => ({
              href: reportPageHref({
                report: query.report,
                period,
                bookId: book.id,
              }),
              label: book.active ? book.name : `${book.name} (nonaktif)`,
              mobileLabel: book.active
                ? book.name
                : `${book.name} (nonaktif)`,
            }))}
          />
          {selectedBook && !selectedBook.active ? (
            <p className="text-[11px] text-muted-foreground">
              Buku ini nonaktif; riwayat dan saldonya tetap bisa dilaporkan.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default async function LaporanPage({
  searchParams,
}: {
  searchParams: Promise<RawReportParams>;
}) {
  await requireUser();
  const params = await searchParams;

  if (!isGoogleConfigured() && !isDemoMode()) {
    return (
      <div className="space-y-4">
        <PageHeader
          id="tour-laporan-header"
          title="Laporan"
          description="Empat laporan keuangan dalam satu halaman. Hanya baca untuk Bendahara dan Ketua RT."
          mobileDescription="Empat laporan · hanya baca"
        />
        <SetupNotice />
      </div>
    );
  }

  let data: ReportPageData | null = null;
  let loadError: PageError | null = null;
  try {
    data = await getReportData(getSheetServiceDeps(), params);
  } catch (error) {
    loadError = toPageError(error);
  }

  if (loadError || !data) {
    return (
      <div className="space-y-4">
        <PageHeader
          id="tour-laporan-header"
          title="Laporan"
          description="Empat laporan keuangan dalam satu halaman. Hanya baca untuk Bendahara dan Ketua RT."
          mobileDescription="Empat laporan · hanya baca"
        />
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>Gagal membaca data</AlertTitle>
          <AlertDescription>
            {loadError?.message ?? "Data laporan belum dapat ditampilkan."}
            {loadError?.code ? (
              <span className="ml-1 text-xs opacity-80">
                ({loadError.code})
              </span>
            ) : null}
            {loadError ? (
              <CopyDetailButton
                text={`${loadError.message} (${loadError.code})`}
              />
            ) : null}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const { query, books, selectedBook } = data;
  const { period } = query;
  const currentHref = reportPageHref({
    report: query.report,
    period,
    bookId: query.bookId,
  });
  const pdfHref = reportPdfHref({
    report: query.report,
    period,
    bookId: query.bookId,
  });
  const block = reportPdfBlockReason(data.report);
  const showBookPicker = query.report === "buku-kas" && books.length > 0;
  const periodLabelText =
    period.mode === "rentang"
      ? period.label
      : period.label.replace(" - ", " · ");
  const sourceLabel =
    reportSourceLabel(data) ?? (selectedBook ? `tab ${selectedBook.tab}` : null);

  return (
    <div className="space-y-4">
      <PageHeader
        id="tour-laporan-header"
        title="Laporan"
        description="Empat laporan keuangan dalam satu halaman. Hanya baca untuk Bendahara dan Ketua RT."
        mobileDescription="Empat laporan · hanya baca"
        actions={
          <ReportDownloadButton
            key={pdfHref}
            href={pdfHref}
            disabledReason={block?.message}
          />
        }
      />

      <Segmented
        label="Pilih laporan"
        current={currentHref}
        mobileGrid
        options={REPORT_TABS.map((tab) => ({
          href: reportPageHref({
            report: tab.kind,
            period,
            bookId: query.bookId,
          }),
          label: tab.label,
          mobileLabel:
            tab.kind === "rekap-iuran" ? "Rekap Iuran" : tab.label,
        }))}
      />

      {data.notice ? (
        <Alert>
          <Info />
          <AlertTitle>Periode dikembalikan ke bawaan</AlertTitle>
          <AlertDescription>{data.notice}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="hidden sm:block">
        <CardHeader className="gap-1">
          <h2 className="text-sm font-semibold">Filter laporan</h2>
          <p className="text-[11.5px] text-muted-foreground">
            Periode dan buku tersimpan di URL, jadi bisa dimuat ulang atau
            dibagikan.
          </p>
        </CardHeader>
        <CardContent>
          <FilterControls data={data} currentHref={currentHref} />
        </CardContent>
      </Card>

      <Card className="sm:hidden">
        <CardContent className="pt-1">
          <details className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg py-1">
              <div className="min-w-0 space-y-1">
                <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                  Periode Laporan
                </p>
                <p className="text-[12px] font-semibold text-ink">
                  {periodLabelText}
                </p>
                {showBookPicker ? (
                  <>
                    <p className="pt-2 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                      Buku kas
                    </p>
                    <p className="text-[12px] font-semibold text-ink">
                      {selectedBook?.name ?? "—"}
                    </p>
                  </>
                ) : null}
              </div>
              <span className="text-[11px] font-semibold text-blue group-open:hidden">
                Ubah
              </span>
              <span className="hidden text-[11px] font-semibold text-blue group-open:inline">
                Tutup
              </span>
            </summary>
            <div className="mt-3 border-t border-line-soft pt-3">
              <FilterControls data={data} currentHref={currentHref} idPrefix="mobile-" />
            </div>
          </details>
        </CardContent>
      </Card>

      {block && block.code === "no_books" ? (
        <Alert>
          <Info />
          <AlertTitle>PDF belum tersedia</AlertTitle>
          <AlertDescription>{block.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[1.125rem] leading-tight font-bold tracking-tight text-ink">
            {reportHeading(data)}
          </h2>
          <p className="mt-1 text-[12px] text-muted-foreground">
            Periode Laporan: {period.label}
          </p>
        </div>
        {!block ? (
          <Badge variant="success" className="gap-1.5">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Angka layar = angka PDF
          </Badge>
        ) : null}
      </div>

      <ReportView report={data.report} />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue/15 bg-blue-soft px-4 py-3 text-[11px] leading-relaxed text-ink-soft">
        <p className="flex items-start gap-2">
          <Info className="mt-0.5 size-3.5 shrink-0 text-blue" aria-hidden="true" />
          PDF menyertakan kop surat RT 31 / RW 06, periode laporan, nomor
          halaman, dan baris tanda tangan Ketua RT & Bendahara.
        </p>
        {sourceLabel ? (
          <p className="font-semibold text-ink-soft">Sumber: {sourceLabel}</p>
        ) : null}
      </div>
    </div>
  );
}

function reportSourceLabel(data: ReportPageData): string | null {
  const { report } = data;
  if (report.kind === "buku-kas" && report.book) {
    return `tab ${report.book.tab}`;
  }
  if (report.kind === "rekap-iuran") return "tab IURAN & REKAP_LEGACY";
  if (report.kind === "tunggakan") return "tab IURAN, TARIF & KK";
  if (report.kind === "konsolidasi") return "buku kas";
  return null;
}

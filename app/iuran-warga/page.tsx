import type { Metadata } from "next";
import { AlertTriangle, Wallet } from "lucide-react";
import { PublicDuesMatrix } from "@/components/public-dues/public-dues-matrix";
import { PublicYearSelect } from "@/components/public-dues/public-year-select";
import { Segmented } from "@/components/shell/segmented";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { todayISO } from "@/lib/domain/date";
import { isDemoMode } from "@/lib/server/demo";
import { isGoogleConfigured } from "@/lib/server/env";
import { toPageError, type PageError } from "@/lib/server/page-error";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import { getPublicDues, type PublicDuesPageData } from "@/lib/sheets/service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Iuran Warga - Kas RT 31",
  description:
    "Status iuran bulanan KK aktif RT 31 RW 06 Perum Surya Residence.",
  robots: { index: false, follow: false },
};

export default async function IuranWargaPage({
  searchParams,
}: {
  searchParams: Promise<{ tahun?: string }>;
}) {
  const params = await searchParams;
  const today = todayISO();
  const currentYear = Number(today.slice(0, 4));

  let data: PublicDuesPageData | null = null;
  let loadError: PageError | null = null;

  if (isGoogleConfigured() || isDemoMode()) {
    try {
      data = await getPublicDues(getSheetServiceDeps(), params.tahun);
    } catch (error) {
      loadError = toPageError(error);
    }
  }

  const unavailable = !data || loadError !== null;
  const displayYear = data?.year ?? currentYear;

  return (
    <main className="min-h-dvh bg-background">
      <header className="border-b border-line/80 bg-card">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-navy text-white">
              <Wallet className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] leading-tight font-bold text-ink">
                Iuran Warga
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                <span className="hidden sm:inline">
                  RT 31 · RW 06 · Perum Surya Residence
                </span>
                <span className="sm:hidden">RT 31 · RW 06</span>
              </p>
            </div>
          </div>

          {!unavailable && data ? (
            <>
              <div className="hidden sm:block">
                <Segmented
                  label="Pilih tahun"
                  options={data.availableYears.map((year) => ({
                    href: `/iuran-warga?tahun=${year}`,
                    label: String(year),
                  }))}
                  current={`/iuran-warga?tahun=${displayYear}`}
                />
              </div>
              <PublicYearSelect years={data.availableYears} year={displayYear} />
            </>
          ) : null}
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
        {unavailable || !data ? (
          <Alert variant="warning">
            <AlertTriangle />
            <AlertTitle>Data iuran belum dapat ditampilkan</AlertTitle>
            <AlertDescription>
              Silakan coba lagi beberapa saat lagi. Bila masih belum bisa,
              hubungi pengurus RT.
            </AlertDescription>
          </Alert>
        ) : (
          <PublicDuesMatrix rows={data.rows} year={data.year} />
        )}
      </div>
    </main>
  );
}

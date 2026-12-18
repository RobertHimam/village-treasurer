import type { Metadata } from "next";
import { AlertTriangle, Wallet } from "lucide-react";
import { PublicDuesMatrix } from "@/components/public-dues/public-dues-matrix";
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
      <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
          <div className="min-w-0 space-y-3">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Wallet className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  RT 31 · RW 06 · Perum Surya Residence
                </p>
                <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                  Iuran Warga
                </h1>
              </div>
            </div>
            <p className="max-w-2xl text-sm text-muted-foreground">
              Status iuran bulanan tiap KK aktif. Halaman ini hanya menampilkan
              status, tanpa nominal atau bukti pembayaran.
            </p>
          </div>

          {!unavailable && data ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Tahun
              </span>
              <Segmented
                label="Pilih tahun"
                options={data.availableYears.map((year) => ({
                  href: `/iuran-warga?tahun=${year}`,
                  label: String(year),
                }))}
                current={`/iuran-warga?tahun=${displayYear}`}
              />
            </div>
          ) : null}
        </header>

        <div className="mt-4 space-y-4">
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
      </div>
    </main>
  );
}

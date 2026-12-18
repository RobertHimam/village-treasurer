import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { HouseholdBrowser } from "@/components/households/household-browser";
import { HouseholdForm } from "@/components/households/household-form";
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
import { UsersRound } from "lucide-react";
import { todayISO } from "@/lib/domain/date";
import type { Household } from "@/lib/domain/types";
import { requireUser } from "@/lib/server/auth";
import { toPageError, type PageError } from "@/lib/server/page-error";
import { isGoogleConfigured } from "@/lib/server/env";
import { isDemoMode } from "@/lib/server/demo";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import { listHouseholds } from "@/lib/sheets/service";

export const dynamic = "force-dynamic";

export default async function KkPage() {
  const user = await requireUser();
  const canWrite = user.role === "bendahara";
  const today = todayISO();

  if (!isGoogleConfigured() && !isDemoMode()) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="KK"
          description="Data kepala keluarga yang terdaftar di RT."
        />
        <SetupNotice />
      </div>
    );
  }

  let households: Household[] = [];
  let loadError: PageError | null = null;

  try {
    households = await listHouseholds(getSheetServiceDeps());
  } catch (error) {
    loadError = toPageError(error);
  }

  const active = households.filter((item) => item.active).length;

  return (
    <WriteProvider>
      <div className="space-y-4">
        <PageHeader
          title="KK"
          description="Nomor rumah unik. KK yang sudah punya pembayaran tidak bisa dihapus; ubah statusnya menjadi nonaktif."
          actions={
            canWrite && !loadError ? (
              <WriteTrigger label="Tambah KK" />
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
            </AlertDescription>
          </Alert>
        ) : null}

        <WriteBanner />

        {!loadError ? (
          <KpiRow>
            <Kpi label="KK terdaftar" value={String(households.length)} />
            <Kpi label="KK aktif" value={String(active)} tone="positive" />
            <Kpi
              label="KK nonaktif"
              value={String(households.length - active)}
            />
            <Kpi
              label="Tanpa tanggal mulai"
              value={String(
                households.filter((item) => !item.joinedOn).length,
              )}
              hint="tidak dibatasi periode"
            />
          </KpiRow>
        ) : null}

        <Card>
          <CardHeader className="gap-1">
            <CardTitle>Daftar KK</CardTitle>
            <CardDescription>
              {households.length} KK terdaftar, {active} aktif.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {households.length === 0 ? (
              <EmptyState
                icon={UsersRound}
                title="Belum ada KK"
                description="Tambahkan KK pertama agar iuran bisa dicatat per rumah."
                action={
                  canWrite ? (
                    <Button asChild variant="outline" className="min-h-11">
                      <Link href="/kk?aksi=baru">Tambah KK</Link>
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <HouseholdBrowser
                households={households}
                today={today}
                canWrite={canWrite}
              />
            )}
          </CardContent>
        </Card>

        {canWrite && !loadError ? (
          <WritePanel
            title="Tambah KK"
            description="Nomor rumah harus unik. Tanggal mulai dipakai untuk membatasi periode iuran yang boleh dibayar."
          >
            <HouseholdForm today={today} />
          </WritePanel>
        ) : null}
      </div>
    </WriteProvider>
  );
}

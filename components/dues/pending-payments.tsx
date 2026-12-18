"use client";

import { useActionState } from "react";
import { AlertTriangle, Play, Trash2 } from "lucide-react";
import {
  cancelDuesPaymentAction,
  resumeDuesPaymentAction,
} from "@/app/actions/dues";
import { FormMessage } from "@/components/form-message";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDateID } from "@/lib/domain/date";
import { formatRupiah } from "@/lib/domain/money";
import type { DuesRecoveryState } from "@/lib/sheets/service";
import { IDLE_STATE } from "@/lib/server/action-result";

function RecoveryForm({
  payment,
  mode,
}: {
  payment: DuesRecoveryState;
  mode: "resume" | "cancel";
}) {
  const [state, action, pending] = useActionState(
    mode === "resume" ? resumeDuesPaymentAction : cancelDuesPaymentAction,
    IDLE_STATE,
  );
  const totalWritten = Object.entries(payment.written)
    .filter(([, value]) => value.split("/")[0] !== "0")
    .map(([tab, value]) => `${tab} ${value}`)
    .join(", ");

  return (
    <form
      action={action}
      className="space-y-2"
      onSubmit={(event) => {
        if (
          mode === "cancel" &&
          !window.confirm(
            `Batalkan pembayaran ${payment.receiptNo}? Baris yang sudah tertulis akan dihapus dan periode itu kembali belum dibayar.`,
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={payment.paymentId} />
      <Button
        type="submit"
        variant={mode === "resume" ? "default" : "outline"}
        disabled={pending}
        className="min-h-11"
      >
        {mode === "resume" ? <Play /> : <Trash2 />}
        {pending
          ? "Memproses…"
          : mode === "resume"
            ? "Lanjutkan pembayaran"
            : "Batalkan pembayaran"}
      </Button>
      {totalWritten ? (
        <p className="text-xs text-muted-foreground tabular-nums">
          Sudah tertulis: {totalWritten}
        </p>
      ) : null}
      <FormMessage state={state} />
    </form>
  );
}

/**
 * Payments that stopped between the IURAN append and the three ledger appends.
 * Shown above the form so a treasurer sees the unfinished payment before
 * starting a new one, with a concrete next step (P1-2).
 */
export function PendingPayments({
  payments,
}: {
  payments: readonly DuesRecoveryState[];
}) {
  if (payments.length === 0) return null;

  return (
    <Card className="border-destructive/40">
      <CardHeader className="gap-1">
        <CardTitle className="flex items-center gap-2">
          <AlertTriangle className="size-4 text-destructive" aria-hidden="true" />
          Pembayaran tertunda ({payments.length})
        </CardTitle>
        <CardDescription>
          Pembayaran ini belum selesai ditulis ke buku kas. Jangan membuat
          pembayaran baru untuk KK dan periode yang sama: lanjutkan agar ketiga
          buku lengkap, atau batalkan agar baris yang sempat tertulis dihapus
          dan periode itu kembali belum dibayar.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {payments.map((payment) => (
          <div
            key={payment.paymentId}
            className="space-y-3 rounded-md border border-border p-3"
          >
            <div className="space-y-1 text-sm">
              <p className="font-semibold tabular-nums">
                {payment.receiptNo} · {formatRupiah(payment.amount)}
              </p>
              <p className="text-muted-foreground">
                {payment.household.houseNo} — {payment.household.headName} ·{" "}
                {formatDateID(payment.date)}
              </p>
              <p className="text-muted-foreground tabular-nums">
                Periode: {payment.periods.join(", ")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <RecoveryForm payment={payment} mode="resume" />
              <RecoveryForm payment={payment} mode="cancel" />
            </div>
          </div>
        ))}
        <Alert>
          <AlertTriangle />
          <AlertTitle>Kenapa bisa terjadi?</AlertTitle>
          <AlertDescription>
            Koneksi ke spreadsheet terputus di tengah penyimpanan, sehingga
            hanya sebagian baris yang tertulis. Kuitansi baru sah setelah semua
            baris buku kas lengkap.
          </AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  );
}

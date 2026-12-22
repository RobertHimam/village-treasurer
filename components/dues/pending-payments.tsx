"use client";

import { useActionState } from "react";
import { AlertTriangle, Play, Trash2 } from "lucide-react";
import {
  cancelDuesPaymentAction,
  resumeDuesPaymentAction,
} from "@/app/actions/dues";
import { FormMessage } from "@/components/form-message";
import {
  useClearWriteSuccess,
  useLatestMutationFeedback,
  useWriteClearSuccess,
  useWriteResetSignal,
} from "@/components/shell/write-panel";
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

function PaymentRecovery({ payment }: { payment: DuesRecoveryState }) {
  const [resumeState, resumeAction, resumePending] = useActionState(
    resumeDuesPaymentAction,
    IDLE_STATE,
  );
  const [cancelState, cancelAction, cancelPending] = useActionState(
    cancelDuesPaymentAction,
    IDLE_STATE,
  );
  useClearWriteSuccess(resumeState);
  useClearWriteSuccess(cancelState);
  const clearSuccess = useWriteClearSuccess();
  const latestFeedback = useLatestMutationFeedback(resumeState, cancelState);
  const totalWritten = Object.entries(payment.written)
    .filter(([, value]) => value.split("/")[0] !== "0")
    .map(([tab, value]) => `${tab} ${value}`)
    .join(", ");

  return (
    <div className="space-y-3 rounded-xl border border-line p-3">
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
      <div className="flex flex-wrap items-start gap-2">
        <form
          action={resumeAction}
          className="space-y-2"
          onSubmit={() => clearSuccess()}
        >
          <input type="hidden" name="id" value={payment.paymentId} />
          <Button
            type="submit"
            disabled={resumePending}
            className="min-h-11"
          >
            <Play />
            {resumePending ? "Memproses…" : "Lanjutkan pembayaran"}
          </Button>
        </form>
        <form
          action={cancelAction}
          className="space-y-2"
          onSubmit={(event) => {
            if (
              !window.confirm(
                `Batalkan pembayaran ${payment.receiptNo}? Baris yang sudah tertulis akan dihapus dan periode itu kembali belum dibayar.`,
              )
            ) {
              event.preventDefault();
              return;
            }
            clearSuccess();
          }}
        >
          <input type="hidden" name="id" value={payment.paymentId} />
          <Button
            type="submit"
            variant="outline"
            disabled={cancelPending}
            className="min-h-11"
          >
            <Trash2 />
            {cancelPending ? "Memproses…" : "Batalkan pembayaran"}
          </Button>
        </form>
      </div>
      {totalWritten ? (
        <p className="text-xs text-muted-foreground tabular-nums">
          Sudah tertulis: {totalWritten}
        </p>
      ) : null}
      {latestFeedback ? <FormMessage state={latestFeedback} /> : null}
    </div>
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
  const resetSignal = useWriteResetSignal();
  if (payments.length === 0) return null;

  return (
    <Card className="border-rose/20">
      <CardHeader className="gap-1">
        <CardTitle className="flex items-center gap-2">
          <AlertTriangle className="size-4 text-rose" aria-hidden="true" />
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
          <PaymentRecovery
            key={`${payment.paymentId}-${resetSignal}`}
            payment={payment}
          />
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

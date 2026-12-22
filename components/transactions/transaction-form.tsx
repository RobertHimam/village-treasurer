"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { CalendarDays, TrendingDown, TrendingUp } from "lucide-react";
import { createTransactionAction } from "@/app/actions/transactions";
import { FieldError, FormMessage } from "@/components/form-message";
import { useWriteSuccess } from "@/components/shell/write-panel";
import { useEditedActionFields } from "@/hooks/use-edited-action-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatRupiah, parseRupiah } from "@/lib/domain/money";
import type { Book } from "@/lib/domain/types";
import { IDLE_STATE } from "@/lib/server/action-result";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { useActionSyncKey } from "@/hooks/use-action-sync-key";
import { cn } from "@/lib/utils";

interface Props {
  book: Book;
  today: string;
  currentBalance?: number;
}

/**
 * The book comes from the selected chip, never from a stale <select> default.
 * The parent also keys this component by book id.
 */
export function TransactionForm({ book, today, currentBalance }: Props) {
  const [state, action, pending] = useActionState(
    createTransactionAction,
    IDLE_STATE,
  );
  useWriteSuccess(state);
  const { markEdited, fieldErrors, showMessage } =
    useEditedActionFields(state);
  const id = useIdempotencyKey(state);
  const syncKey = useActionSyncKey(state);
  const uid = useId();
  const amountRef = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState("");
  const [kind, setKind] = useState<"in" | "out">("in");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(today);

  useEffect(() => {
    if (state.status === "success") {
      if (amountRef.current) amountRef.current.value = "";
      setAmount("");
      setKind("in");
      setDescription("");
      setDate(today);
    }
  }, [state, today]);

  const parsed = parseRupiah(amount);
  const previewBalance =
    currentBalance !== undefined
      ? currentBalance +
        (parsed ? (kind === "in" ? parsed : -parsed) : 0)
      : null;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="bookId" value={book.id} />

      <div className="space-y-2">
        <Label htmlFor={`${uid}-amount`}>Nominal</Label>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-muted-foreground">
            Rp
          </span>
          <Input
            ref={amountRef}
            id={`${uid}-amount`}
            name="amount"
            inputMode="numeric"
            placeholder="0"
            required
            autoFocus
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              markEdited("amount");
            }}
            className="h-12 pl-10 text-lg font-semibold tabular-nums"
            aria-invalid={Boolean(fieldErrors?.amount)}
            aria-describedby={
              fieldErrors?.amount
                ? `${uid}-amount-help ${uid}-amount-error`
                : `${uid}-amount-help`
            }
          />
        </div>
        <p id={`${uid}-amount-help`} className="text-[11px] text-muted-foreground">
          Bilangan bulat rupiah, contoh 65.000.
        </p>
        <div id={`${uid}-amount-error`}>
          <FieldError message={fieldErrors?.amount} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${uid}-description`}>Keterangan</Label>
        <Input
          id={`${uid}-description`}
          name="description"
          maxLength={200}
          placeholder="Contoh: Iuran sampah Desember"
          required
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            markEdited("description");
          }}
          aria-invalid={Boolean(fieldErrors?.description)}
          aria-describedby={
            fieldErrors?.description ? `${uid}-description-error` : undefined
          }
        />
        <div id={`${uid}-description-error`}>
          <FieldError message={fieldErrors?.description} />
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-[13px] leading-none font-semibold text-ink-soft">
          Jenis
        </legend>
        <div key={`type-${syncKey}`} className="grid grid-cols-2 gap-2">
          {[
            { value: "in" as const, label: "Masuk", icon: TrendingUp },
            { value: "out" as const, label: "Keluar", icon: TrendingDown },
          ].map((option) => {
            const Icon = option.icon;
            return (
              <label
                key={option.value}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 text-[13px] font-semibold transition-colors",
                  "has-[:checked]:border-blue has-[:checked]:bg-blue-soft has-[:checked]:text-blue",
                  "has-[:focus-visible]:border-blue has-[:focus-visible]:ring-[4px] has-[:focus-visible]:ring-blue/15",
                  "border-line bg-card text-ink-soft hover:bg-muted",
                )}
              >
                <input
                  type="radio"
                  name="type"
                  value={option.value}
                  checked={kind === option.value}
                  onChange={() => {
                    setKind(option.value);
                    markEdited("type");
                  }}
                  className="sr-only"
                />
                <Icon className="size-4" aria-hidden="true" />
                {option.label}
              </label>
            );
          })}
        </div>
        <FieldError message={fieldErrors?.type} />
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor={`${uid}-date`}>Tanggal</Label>
        <div className="relative">
          <CalendarDays
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id={`${uid}-date`}
            name="date"
            type="date"
            value={date}
            max={today}
            required
            className="pl-9"
            onChange={(event) => {
              setDate(event.target.value);
              markEdited("date");
            }}
            aria-invalid={Boolean(fieldErrors?.date)}
            aria-describedby={
              fieldErrors?.date ? `${uid}-date-error` : undefined
            }
          />
        </div>
        <div id={`${uid}-date-error`}>
          <FieldError message={fieldErrors?.date} />
        </div>
      </div>

      {currentBalance !== undefined ? (
        <div className="space-y-2 rounded-xl border border-line-soft bg-muted/50 px-3.5 py-3 text-[12.5px]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Buku tujuan</span>
            <span className="font-semibold text-ink">{book.name}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Saldo setelah simpan</span>
            <span className="font-bold text-ink tabular-nums">
              {previewBalance !== null ? formatRupiah(previewBalance) : "—"}
            </span>
          </div>
        </div>
      ) : null}

      {showMessage ? <FormMessage state={state} /> : null}

      <div className="space-y-2">
        <Button
          type="submit"
          disabled={pending || !id}
          className="min-h-11 w-full text-base"
        >
          {pending ? "Menyimpan…" : `Simpan ke ${book.name}`}
        </Button>
        <p className="text-center text-[11px] text-muted-foreground">
          Data ditulis ke spreadsheet · kunci tulis aktif
        </p>
      </div>
    </form>
  );
}

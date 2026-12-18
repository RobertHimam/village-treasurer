"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { createTransactionAction } from "@/app/actions/transactions";
import { FieldError, FormMessage } from "@/components/form-message";
import { useWriteSuccess } from "@/components/shell/write-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Book } from "@/lib/domain/types";
import { IDLE_STATE } from "@/lib/server/action-result";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { cn } from "@/lib/utils";

interface Props {
  book: Book;
  today: string;
}

/**
 * The book comes from the selected chip, never from a stale <select> default
 * (Nanami #1). The parent also keys this component by book id.
 */
export function TransactionForm({ book, today }: Props) {
  const [state, action, pending] = useActionState(
    createTransactionAction,
    IDLE_STATE,
  );
  useWriteSuccess(state);
  const id = useIdempotencyKey(state);
  const uid = useId();
  const amountRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.status === "success") {
      if (amountRef.current) amountRef.current.value = "";
      if (descriptionRef.current) descriptionRef.current.value = "";
    }
  }, [state]);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="bookId" value={book.id} />

      <div className="space-y-2">
        <Label htmlFor={`${uid}-amount`}>Nominal</Label>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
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
            className="pl-9 text-lg tabular-nums"
            aria-invalid={Boolean(state.fieldErrors?.amount)}
            aria-describedby={
              state.fieldErrors?.amount ? `${uid}-amount-error` : undefined
            }
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Bilangan bulat rupiah, contoh 65.000.
        </p>
        <div id={`${uid}-amount-error`}>
          <FieldError message={state.fieldErrors?.amount} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${uid}-description`}>Keterangan</Label>
        <Input
          ref={descriptionRef}
          id={`${uid}-description`}
          name="description"
          maxLength={200}
          placeholder="Contoh: Iuran sampah Desember"
          required
          aria-invalid={Boolean(state.fieldErrors?.description)}
          aria-describedby={
            state.fieldErrors?.description
              ? `${uid}-description-error`
              : undefined
          }
        />
        <div id={`${uid}-description-error`}>
          <FieldError message={state.fieldErrors?.description} />
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm leading-none font-medium">Jenis</legend>
        <div className="flex gap-2">
          {[
            { value: "in", label: "Masuk" },
            { value: "out", label: "Keluar" },
          ].map((option, index) => (
            <label
              key={option.value}
              className={cn(
                "flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors",
                "has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground",
              )}
            >
              <input
                type="radio"
                name="type"
                value={option.value}
                defaultChecked={index === 0}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
        <FieldError message={state.fieldErrors?.type} />
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor={`${uid}-date`}>Tanggal</Label>
        <Input
          id={`${uid}-date`}
          name="date"
          type="date"
          defaultValue={today}
          max={today}
          required
          aria-invalid={Boolean(state.fieldErrors?.date)}
          aria-describedby={
            state.fieldErrors?.date ? `${uid}-date-error` : undefined
          }
        />
        <div id={`${uid}-date-error`}>
          <FieldError message={state.fieldErrors?.date} />
        </div>
      </div>

      <FormMessage state={state} />

      <Button
        type="submit"
        disabled={pending || !id}
        className="min-h-11 w-full text-base"
      >
        {pending ? "Menyimpan…" : `Simpan ke ${book.name}`}
      </Button>
    </form>
  );
}

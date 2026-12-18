"use client";

import { useActionState, useId, useState } from "react";
import { createRateAction } from "@/app/actions/dues";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { FieldError, FormMessage } from "@/components/form-message";
import { useWriteSuccess } from "@/components/shell/write-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatRupiah, parseRupiah } from "@/lib/domain/money";
import { IDLE_STATE } from "@/lib/server/action-result";

interface Props {
  today: string;
}

const AMOUNT_FIELDS = [
  { key: "total", label: "Total" },
  { key: "kasRt", label: "Kas RT" },
  { key: "dansos", label: "DANSOS" },
  { key: "seventeen", label: "17-an" },
] as const;

type AmountKey = (typeof AMOUNT_FIELDS)[number]["key"];

/**
 * Rates are append-only: the form always creates a new row with its own
 * "Berlaku Dari", so an old rate keeps valuating the periods it covered.
 */
export function RateForm({ today }: Props) {
  const [state, action, pending] = useActionState(
    createRateAction,
    IDLE_STATE,
  );
  useWriteSuccess(state);
  const id = useIdempotencyKey(state);
  const uid = useId();
  const [amounts, setAmounts] = useState<Record<AmountKey, string>>({
    total: "",
    kasRt: "",
    dansos: "",
    seventeen: "",
  });

  const parts = (["kasRt", "dansos", "seventeen"] as const).map((key) =>
    parseRupiah(amounts[key]),
  );
  const partsSum = parts.every((value) => value !== null)
    ? parts.reduce((sum, value) => sum + (value ?? 0), 0)
    : null;
  const total = parseRupiah(amounts.total);
  const balanced =
    partsSum !== null && total !== null ? partsSum === total : null;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${uid}-year`}>Tahun</Label>
          <Input
            id={`${uid}-year`}
            name="year"
            type="number"
            inputMode="numeric"
            min={2000}
            max={2100}
            defaultValue={Number(today.slice(0, 4))}
            required
            aria-invalid={Boolean(state.fieldErrors?.year)}
            aria-describedby={
              state.fieldErrors?.year ? `${uid}-year-error` : undefined
            }
          />
          <div id={`${uid}-year-error`}>
            <FieldError message={state.fieldErrors?.year} />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${uid}-date`}>Berlaku Dari</Label>
          <Input
            id={`${uid}-date`}
            name="effectiveFrom"
            type="date"
            defaultValue={today}
            required
            aria-invalid={Boolean(state.fieldErrors?.effectiveFrom)}
            aria-describedby={
              state.fieldErrors?.effectiveFrom
                ? `${uid}-date-error`
                : undefined
            }
          />
          <p className="text-xs text-muted-foreground">
            Tarif berlaku untuk periode mulai tanggal itu.
          </p>
          <div id={`${uid}-date-error`}>
            <FieldError message={state.fieldErrors?.effectiveFrom} />
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {AMOUNT_FIELDS.map((field) => (
          <div className="space-y-2" key={field.key}>
            <Label htmlFor={`${uid}-${field.key}`}>{field.label}</Label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
                Rp
              </span>
              <Input
                id={`${uid}-${field.key}`}
                name={field.key}
                inputMode="numeric"
                placeholder="0"
                required
                value={amounts[field.key]}
                onChange={(event) =>
                  setAmounts((current) => ({
                    ...current,
                    [field.key]: event.target.value,
                  }))
                }
                className="pl-9 tabular-nums"
                aria-invalid={Boolean(state.fieldErrors?.[field.key])}
                aria-describedby={
                  state.fieldErrors?.[field.key]
                    ? `${uid}-${field.key}-error`
                    : undefined
                }
              />
            </div>
            <div id={`${uid}-${field.key}-error`}>
              <FieldError message={state.fieldErrors?.[field.key]} />
            </div>
          </div>
        ))}
      </div>

      <p className="text-sm text-muted-foreground tabular-nums">
        {partsSum !== null ? (
          balanced ? (
            <span className="text-foreground">
              Jumlah ketiga bagian {formatRupiah(partsSum)} sama dengan total.
            </span>
          ) : (
            <span>
              Jumlah ketiga bagian: {formatRupiah(partsSum)}
              {total !== null && total !== partsSum
                ? ` — belum sama dengan total ${formatRupiah(total)}.`
                : "."}
            </span>
          )
        ) : (
          "Isi Total lalu ketiga bagiannya; jumlahnya harus sama persis."
        )}
      </p>

      <FormMessage state={state} />

      <Button
        type="submit"
        disabled={pending || !id}
        className="min-h-11 w-full text-base"
      >
        {pending ? "Menyimpan…" : "Simpan tarif baru"}
      </Button>
    </form>
  );
}

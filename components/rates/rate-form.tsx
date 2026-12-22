"use client";

import { useActionState, useId, useState } from "react";
import { CalendarDays } from "lucide-react";
import { createRateAction } from "@/app/actions/dues";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { FieldError, FormMessage } from "@/components/form-message";
import { useWriteSuccess } from "@/components/shell/write-panel";
import { useEditedActionFields } from "@/hooks/use-edited-action-fields";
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
  const { markEdited, fieldErrors, showMessage } =
    useEditedActionFields(state);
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
            className="tabular-nums"
            onChange={() => markEdited("year")}
            aria-invalid={Boolean(fieldErrors?.year)}
            aria-describedby={
              fieldErrors?.year ? `${uid}-year-error` : undefined
            }
          />
          <div id={`${uid}-year-error`}>
            <FieldError message={fieldErrors?.year} />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${uid}-date`}>Berlaku Dari</Label>
          <div className="relative">
            <CalendarDays
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id={`${uid}-date`}
              name="effectiveFrom"
              type="date"
              defaultValue={today}
              required
              className="pl-9"
              onChange={() => markEdited("effectiveFrom")}
              aria-invalid={Boolean(fieldErrors?.effectiveFrom)}
              aria-describedby={
                fieldErrors?.effectiveFrom ? `${uid}-date-error` : undefined
              }
            />
          </div>
          <p className="text-[11px] text-muted-foreground">
            Tarif berlaku untuk periode mulai tanggal itu.
          </p>
          <div id={`${uid}-date-error`}>
            <FieldError message={fieldErrors?.effectiveFrom} />
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {AMOUNT_FIELDS.map((field) => (
          <div className="space-y-2" key={field.key}>
            <Label htmlFor={`${uid}-${field.key}`}>{field.label}</Label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-muted-foreground">
                Rp
              </span>
              <Input
                id={`${uid}-${field.key}`}
                name={field.key}
                inputMode="numeric"
                placeholder="0"
                required
                value={amounts[field.key]}
                onChange={(event) => {
                  setAmounts((current) => ({
                    ...current,
                    [field.key]: event.target.value,
                  }));
                  // Total and the three parts are coupled: editing any amount
                  // invalidates the old mismatch error for all of them.
                  markEdited("total", "kasRt", "dansos", "seventeen");
                }}
                className="pl-10 font-semibold tabular-nums"
                aria-invalid={Boolean(fieldErrors?.[field.key])}
                aria-describedby={
                  fieldErrors?.[field.key]
                    ? `${uid}-${field.key}-error`
                    : undefined
                }
              />
            </div>
            <div id={`${uid}-${field.key}-error`}>
              <FieldError message={fieldErrors?.[field.key]} />
            </div>
          </div>
        ))}
      </div>

      <p className="rounded-xl border border-line-soft bg-muted/50 px-3.5 py-3 text-[12px] text-muted-foreground tabular-nums">
        {partsSum !== null ? (
          balanced ? (
            <span className="text-emerald">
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

      {showMessage ? <FormMessage state={state} /> : null}

      <div className="space-y-2">
        <Button
          type="submit"
          disabled={pending || !id}
          className="min-h-11 w-full text-base"
        >
          {pending ? "Menyimpan…" : "Simpan tarif baru"}
        </Button>
        <p className="text-center text-[11px] text-muted-foreground">
          Data ditulis ke spreadsheet · kunci tulis aktif
        </p>
      </div>
    </form>
  );
}

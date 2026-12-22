"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { CalendarDays, Check, CheckCircle2 } from "lucide-react";
import { createDuesPaymentAction } from "@/app/actions/dues";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { useActionSyncKey } from "@/hooks/use-action-sync-key";
import { FieldError, FormMessage } from "@/components/form-message";
import { useWriteSuccess } from "@/components/shell/write-panel";
import { useEditedActionFields } from "@/hooks/use-edited-action-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { formatDateID } from "@/lib/domain/date";
import { formatRupiah, parseRupiah } from "@/lib/domain/money";
import { IDLE_STATE } from "@/lib/server/action-result";
import { cn } from "@/lib/utils";

export interface DuesHouseholdOption {
  id: string;
  houseNo: string;
  headName: string;
  /** ISO joined date; periods before its month are not this KK's duty. */
  joinedOn: string;
}

export interface DuesPeriodOption {
  year: number;
  month: number;
  amount: number;
  kasRt: number;
  dansos: number;
  seventeen: number;
}

interface Props {
  households: DuesHouseholdOption[];
  /** Periods that are due and covered by a rate, oldest first. */
  periods: DuesPeriodOption[];
  /** householdId -> period codes already settled ("2026-01"). */
  paidByHousehold: Record<string, string[]>;
  /** householdId -> period codes held by an unfinished payment. */
  pendingByHousehold?: Record<string, string[]>;
  today: string;
}

function code(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function monthLabel(month: number): string {
  return [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ][month - 1];
}

/**
 * One payment can settle several periods: tick them, and the amount must equal
 * the sum of those periods exactly — no partial payment, no overpayment.
 */
export function DuesPaymentForm({
  households,
  periods,
  paidByHousehold,
  pendingByHousehold = {},
  today,
}: Props) {
  const [state, action, pending] = useActionState(
    createDuesPaymentAction,
    IDLE_STATE,
  );
  useWriteSuccess(state);
  const { markEdited, fieldErrors, showMessage } =
    useEditedActionFields(state);
  const id = useIdempotencyKey(state);
  const syncKey = useActionSyncKey(state);
  const uid = useId();

  const [householdId, setHouseholdId] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState("");

  const household = households.find((item) => item.id === householdId);
  const paid = new Set(paidByHousehold[householdId] ?? []);
  const pendingPeriods = new Set(pendingByHousehold[householdId] ?? []);
  const joinedKey = (() => {
    if (!household?.joinedOn || !/^\d{4}-\d{2}-\d{2}$/.test(household.joinedOn)) {
      return null;
    }
    return (
      Number(household.joinedOn.slice(0, 4)) * 12 +
      Number(household.joinedOn.slice(5, 7))
    );
  })();
  const isBeforeJoin = (period: DuesPeriodOption) =>
    joinedKey !== null && period.year * 12 + period.month < joinedKey;
  const chosen = periods.filter((period) =>
    selected.has(code(period.year, period.month)),
  );
  const total = chosen.reduce((sum, period) => sum + period.amount, 0);
  const split = chosen.reduce(
    (sum, period) => ({
      kasRt: sum.kasRt + period.kasRt,
      dansos: sum.dansos + period.dansos,
      seventeen: sum.seventeen + period.seventeen,
    }),
    { kasRt: 0, dansos: 0, seventeen: 0 },
  );
  const parsedAmount = parseRupiah(amount);
  const amountMatches = chosen.length > 0 && parsedAmount === total;

  useEffect(() => {
    if (state.status === "success") {
      setSelected(new Set());
      setAmount("");
    }
  }, [state]);

  function toggle(period: DuesPeriodOption) {
    const key = code(period.year, period.month);
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSelected(next);
    const sum = periods
      .filter((item) => next.has(code(item.year, item.month)))
      .reduce((accumulator, item) => accumulator + item.amount, 0);
    setAmount(sum > 0 ? String(sum) : "");
  }

  function changeHousehold(nextId: string) {
    setHouseholdId(nextId);
    setSelected(new Set());
    setAmount("");
  }

  const years = [...new Set(periods.map((period) => period.year))].sort(
    (a, b) => a - b,
  );
  const availableCount = periods.filter(
    (period) =>
      !paid.has(code(period.year, period.month)) && !isBeforeJoin(period),
  ).length;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="householdId" value={householdId} />

      <div className="space-y-2">
        <Label htmlFor={`${uid}-kk`}>Pilih KK</Label>
        <Select
          key={`kk-${syncKey}`}
          id={`${uid}-kk`}
          value={householdId}
          onChange={(event) => {
            changeHousehold(event.target.value);
            markEdited("householdId", "periods", "amount");
          }}
          required
          aria-invalid={Boolean(fieldErrors?.householdId)}
          aria-describedby={
            fieldErrors?.householdId ? `${uid}-kk-error` : undefined
          }
        >
          <option value="">Pilih KK…</option>
          {households.map((item) => (
            <option key={item.id} value={item.id}>
              {item.houseNo} — {item.headName}
            </option>
          ))}
        </Select>
        {household?.joinedOn ? (
          <p className="text-[11px] text-muted-foreground">
            Terdaftar {formatDateID(household.joinedOn)}
          </p>
        ) : null}
        <div id={`${uid}-kk-error`}>
          <FieldError message={fieldErrors?.householdId} />
        </div>
      </div>

      <fieldset key={`periods-${syncKey}`} className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <legend className="text-[13px] leading-none font-semibold text-ink-soft">
            Periode yang dibayar
          </legend>
          {chosen.length > 0 ? (
            <span className="text-[11px] font-medium text-blue tabular-nums">
              {chosen.length} dipilih · {formatRupiah(total)}
            </span>
          ) : null}
        </div>

        {!householdId ? (
          <p className="rounded-xl border border-line-soft bg-muted/40 px-3 py-3 text-[12.5px] text-muted-foreground">
            Pilih KK dulu untuk melihat periode yang belum dibayar.
          </p>
        ) : periods.length === 0 ? (
          <p className="rounded-xl border border-line-soft bg-muted/40 px-3 py-3 text-[12.5px] text-muted-foreground">
            Belum ada tarif atau periode jatuh tempo. Tambahkan tarif dulu di
            halaman Tarif.
          </p>
        ) : availableCount === 0 ? (
          <p className="rounded-xl border border-line-soft bg-muted/40 px-3 py-3 text-[12.5px] text-muted-foreground">
            Semua periode berjalan untuk KK ini sudah lunas.
          </p>
        ) : null}

        {householdId && availableCount > 0
          ? years.map((year) => {
              const yearPeriods = periods.filter(
                (period) => period.year === year,
              );
              if (
                !yearPeriods.some(
                  (period) =>
                    !paid.has(code(period.year, period.month)) &&
                    !isBeforeJoin(period),
                )
              ) {
                return null;
              }
              return (
                <div key={year} className="space-y-2 pt-1">
                  <p className="text-[10px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                    {year}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {yearPeriods.map((period) => {
                      const key = code(period.year, period.month);
                      const isPaid = paid.has(key);
                      const isPending = pendingPeriods.has(key);
                      const beforeJoin = isBeforeJoin(period);
                      const isChecked = selected.has(key);
                      const blocked = isPaid || beforeJoin || isPending;
                      return (
                        <label
                          key={key}
                          className={cn(
                            "flex min-h-16 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[12px] font-medium transition-colors",
                            "has-[:focus-visible]:border-blue has-[:focus-visible]:ring-[4px] has-[:focus-visible]:ring-blue/15",
                            isChecked
                              ? "border-blue bg-blue-soft text-blue"
                              : blocked
                                ? "cursor-not-allowed border-line-soft bg-muted text-muted-foreground"
                                : "cursor-pointer border-line bg-card hover:border-blue/40",
                          )}
                        >
                          <input
                            type="checkbox"
                            name="periods"
                            value={key}
                            checked={isChecked}
                            disabled={blocked}
                            onChange={() => {
                              toggle(period);
                              markEdited("periods", "amount");
                            }}
                            className="sr-only"
                          />
                          <span className="min-w-0">
                            <span className="block text-[12.5px] font-semibold tabular-nums">
                              {monthLabel(period.month)} {period.year}
                            </span>
                            {isPaid ? (
                              <Badge
                                variant="success"
                                className="mt-1 px-1.5 py-0 text-[10px]"
                              >
                                Lunas
                              </Badge>
                            ) : beforeJoin ? (
                              <span className="mt-1 block text-[10px]">
                                sebelum gabung
                              </span>
                            ) : isPending ? (
                              <Badge
                                variant="warning"
                                className="mt-1 px-1.5 py-0 text-[10px]"
                              >
                                tertunda
                              </Badge>
                            ) : (
                              <span className="mt-1 block text-[10px] text-muted-foreground tabular-nums">
                                {formatRupiah(period.amount)}
                              </span>
                            )}
                          </span>
                          {isChecked ? (
                            <Check className="size-4 shrink-0" aria-hidden="true" />
                          ) : null}
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })
          : null}

        <div id={`${uid}-periods-error`}>
          <FieldError message={fieldErrors?.periods} />
        </div>
      </fieldset>

      <div className="space-y-1.5 rounded-xl border border-line-soft bg-muted/50 px-3.5 py-3 text-[12px]">
        <div className="flex items-center justify-between gap-3">
          <span className="font-semibold text-ink">Tagihan terpilih</span>
          <span className="text-muted-foreground tabular-nums">
            {chosen.length} periode
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">Total</span>
          <span className="text-[15px] font-bold text-ink tabular-nums">
            {formatRupiah(total)}
          </span>
        </div>
        <p className="text-[10.5px] text-muted-foreground tabular-nums">
          Kas RT {formatRupiah(split.kasRt)} · DANSOS{" "}
          {formatRupiah(split.dansos)} · 17-an {formatRupiah(split.seventeen)}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${uid}-amount`}>Nominal diterima</Label>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-muted-foreground">
            Rp
          </span>
          <Input
            id={`${uid}-amount`}
            name="amount"
            inputMode="numeric"
            placeholder="0"
            required
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              markEdited("amount");
            }}
            className="h-12 pr-10 pl-10 text-lg font-semibold tabular-nums"
            aria-invalid={Boolean(fieldErrors?.amount)}
            aria-describedby={
              fieldErrors?.amount ? `${uid}-amount-error` : undefined
            }
          />
          {amountMatches ? (
            <CheckCircle2
              className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-emerald"
              aria-hidden="true"
            />
          ) : null}
        </div>
        <p className="text-[11px] text-muted-foreground">
          Harus sama persis dengan tagihan; tidak ada pembayaran sebagian.
        </p>
        <div id={`${uid}-amount-error`}>
          <FieldError message={fieldErrors?.amount} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${uid}-date`}>Tanggal diterima</Label>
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
            onChange={(event) => {
              setDate(event.target.value);
              markEdited("date");
            }}
            required
            className="pl-9"
            aria-invalid={Boolean(fieldErrors?.date)}
            aria-describedby={
              fieldErrors?.date ? `${uid}-date-error` : undefined
            }
          />
        </div>
        <p className="text-[11px] text-muted-foreground">
          Tanggal uang diterima, tidak boleh melebihi hari ini.
        </p>
        <div id={`${uid}-date-error`}>
          <FieldError message={fieldErrors?.date} />
        </div>
      </div>

      {showMessage ? <FormMessage state={state} /> : null}

      <div className="space-y-2">
        <Button
          type="submit"
          disabled={pending || !id || chosen.length === 0 || !amountMatches}
          className="min-h-11 w-full text-base"
        >
          {pending
            ? "Menyimpan…"
            : `Terima ${formatRupiah(total)} & buat kuitansi`}
        </Button>
        <p className="text-center text-[11px] text-muted-foreground">
          Data ditulis ke spreadsheet · kunci tulis aktif
        </p>
      </div>
    </form>
  );
}

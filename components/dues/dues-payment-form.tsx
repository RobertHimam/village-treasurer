"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { createDuesPaymentAction } from "@/app/actions/dues";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { FieldError, FormMessage } from "@/components/form-message";
import { useWriteSuccess } from "@/components/shell/write-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { formatRupiah } from "@/lib/domain/money";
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
  const id = useIdempotencyKey(state);
  const uid = useId();

  const [householdId, setHouseholdId] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState("");

  const paid = new Set(paidByHousehold[householdId] ?? []);
  const pendingPeriods = new Set(pendingByHousehold[householdId] ?? []);
  const joinedKey = (() => {
    const household = households.find((item) => item.id === householdId);
    if (!household?.joinedOn || !/^\d{4}-\d{2}-\d{2}$/.test(household.joinedOn)) {
      return null;
    }
    return Number(household.joinedOn.slice(0, 4)) * 12 + Number(household.joinedOn.slice(5, 7));
  })();
  const isBeforeJoin = (period: DuesPeriodOption) =>
    joinedKey !== null &&
    period.year * 12 + period.month < joinedKey;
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
        <Label htmlFor={`${uid}-kk`}>KK yang membayar</Label>
        <Select
          id={`${uid}-kk`}
          value={householdId}
          onChange={(event) => changeHousehold(event.target.value)}
          required
          aria-invalid={Boolean(state.fieldErrors?.householdId)}
          aria-describedby={
            state.fieldErrors?.householdId ? `${uid}-kk-error` : undefined
          }
        >
          <option value="">Pilih KK…</option>
          {households.map((household) => (
            <option key={household.id} value={household.id}>
              {household.houseNo} — {household.headName}
            </option>
          ))}
        </Select>
        <div id={`${uid}-kk-error`}>
          <FieldError message={state.fieldErrors?.householdId} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${uid}-date`}>Tanggal diterima</Label>
        <Input
          id={`${uid}-date`}
          name="date"
          type="date"
          value={date}
          max={today}
          onChange={(event) => setDate(event.target.value)}
          required
          aria-invalid={Boolean(state.fieldErrors?.date)}
          aria-describedby={
            state.fieldErrors?.date ? `${uid}-date-error` : undefined
          }
        />
        <p className="text-xs text-muted-foreground">
          Tanggal uang diterima, tidak boleh melebihi hari ini.
        </p>
        <div id={`${uid}-date-error`}>
          <FieldError message={state.fieldErrors?.date} />
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm leading-none font-medium">
          Periode yang dibayar
        </legend>

        {!householdId ? (
          <p className="text-sm text-muted-foreground">
            Pilih KK dulu untuk melihat periode yang belum dibayar.
          </p>
        ) : periods.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Belum ada tarif atau periode jatuh tempo. Tambahkan tarif dulu di
            halaman Tarif.
          </p>
        ) : availableCount === 0 ? (
          <p className="text-sm text-muted-foreground">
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
                <div key={year} className="space-y-2 pt-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {year}
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                    {yearPeriods.map((period) => {
                      const key = code(period.year, period.month);
                      const isPaid = paid.has(key);
                      const isPending = pendingPeriods.has(key);
                      const beforeJoin = isBeforeJoin(period);
                      const isChecked = selected.has(key);
                      const blocked = isPaid || beforeJoin;
                      return (
                        <label
                          key={key}
                          className={cn(
                            "flex min-h-11 items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors",
                            blocked
                              ? "cursor-not-allowed border-border bg-muted text-muted-foreground"
                              : "cursor-pointer hover:border-primary has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground",
                          )}
                        >
                          <input
                            type="checkbox"
                            name="periods"
                            value={key}
                            checked={isChecked}
                            disabled={blocked}
                            onChange={() => toggle(period)}
                            className="sr-only"
                          />
                          <span className="tabular-nums">
                            {monthLabel(period.month)}
                          </span>
                          {isPaid ? (
                            <Badge variant="secondary">lunas</Badge>
                          ) : beforeJoin ? (
                            <span className="text-xs opacity-80">
                              sebelum gabung
                            </span>
                          ) : isPending ? (
                            <Badge variant="secondary">tertunda</Badge>
                          ) : (
                            <span className="text-xs tabular-nums opacity-80">
                              {formatRupiah(period.amount)}
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })
          : null}

        <div id={`${uid}-periods-error`}>
          <FieldError message={state.fieldErrors?.periods} />
        </div>
      </fieldset>

      <div className="rounded-md border border-border bg-muted/40 p-3 text-sm">
        <p className="tabular-nums">
          <span className="text-muted-foreground">Tagihan terpilih: </span>
          <span className="font-semibold">
            {formatRupiah(total)}
          </span>
          <span className="text-muted-foreground">
            {" "}
            ({chosen.length} periode)
          </span>
        </p>
        {chosen.length > 0 ? (
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            Kas RT {formatRupiah(split.kasRt)} · DANSOS{" "}
            {formatRupiah(split.dansos)} · 17-an {formatRupiah(split.seventeen)}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${uid}-amount`}>Nominal diterima</Label>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
            Rp
          </span>
          <Input
            id={`${uid}-amount`}
            name="amount"
            inputMode="numeric"
            placeholder="0"
            required
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="pl-9 text-lg tabular-nums"
            aria-invalid={Boolean(state.fieldErrors?.amount)}
            aria-describedby={
              state.fieldErrors?.amount ? `${uid}-amount-error` : undefined
            }
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Harus sama persis dengan tagihan terpilih; pembayaran sebagian atau
          lebih tidak diterima.
        </p>
        <div id={`${uid}-amount-error`}>
          <FieldError message={state.fieldErrors?.amount} />
        </div>
      </div>

      <FormMessage state={state} />

      <Button
        type="submit"
        disabled={pending || !id || chosen.length === 0}
        className="min-h-11 w-full text-base"
      >
        {pending
          ? "Menyimpan…"
          : `Terima ${formatRupiah(total)} dan buat kuitansi`}
      </Button>
    </form>
  );
}

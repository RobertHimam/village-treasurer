"use client";

import {
  useActionState,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createTransferAction } from "@/app/actions/transfers";
import { FieldError, FormMessage } from "@/components/form-message";
import { useWriteSuccess } from "@/components/shell/write-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { formatRupiah, parseRupiah } from "@/lib/domain/money";
import type { Book } from "@/lib/domain/types";
import { IDLE_STATE } from "@/lib/server/action-result";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";

interface Props {
  books: Book[];
  balances: Record<string, number>;
  defaultSourceId: string;
  today: string;
}

export function TransferForm({
  books,
  balances,
  defaultSourceId,
  today,
}: Props) {
  const [state, action, pending] = useActionState(
    createTransferAction,
    IDLE_STATE,
  );
  useWriteSuccess(state);
  const outId = useIdempotencyKey(state);
  const inId = useIdempotencyKey(state);
  const uid = useId();
  const amountRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLInputElement>(null);

  const [sourceId, setSourceId] = useState(defaultSourceId);
  const [amount, setAmount] = useState("");
  const [force, setForce] = useState(false);

  const sourceBalance = balances[sourceId] ?? 0;
  const destinations = useMemo(
    () => books.filter((book) => book.id !== sourceId),
    [books, sourceId],
  );
  const [destinationId, setDestinationId] = useState(
    destinations[0]?.id ?? "",
  );
  const parsedAmount = parseRupiah(amount) ?? 0;
  const exceeds = parsedAmount > sourceBalance;

  useEffect(() => {
    if (!destinations.some((book) => book.id === destinationId)) {
      setDestinationId(destinations[0]?.id ?? "");
    }
  }, [destinations, destinationId]);

  useEffect(() => {
    if (state.status === "success") {
      if (amountRef.current) amountRef.current.value = "";
      if (descriptionRef.current) descriptionRef.current.value = "";
      setAmount("");
      setForce(false);
    }
  }, [state]);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="outId" value={outId} />
      <input type="hidden" name="inId" value={inId} />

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
            className="pl-9 text-lg tabular-nums"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-invalid={exceeds || Boolean(state.fieldErrors?.amount)}
            aria-describedby={`${uid}-amount-help`}
          />
        </div>
        <p id={`${uid}-amount-help`} className="text-xs text-muted-foreground">
          Saldo sumber saat ini {formatRupiah(sourceBalance)}.
        </p>
        {exceeds ? (
          <p className="text-sm text-amber-700">
            Nominal melebihi saldo sumber. Centang konfirmasi di bawah bila tetap
            dilanjutkan.
          </p>
        ) : null}
        <FieldError message={state.fieldErrors?.amount} />
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${uid}-description`}>Keterangan</Label>
        <Input
          ref={descriptionRef}
          id={`${uid}-description`}
          name="description"
          maxLength={200}
          placeholder="Contoh: Pinjaman kas DANSOS"
          required
        />
        <FieldError message={state.fieldErrors?.description} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${uid}-source`}>Dari buku</Label>
          <Select
            id={`${uid}-source`}
            name="sourceBookId"
            value={sourceId}
            onChange={(event) => setSourceId(event.target.value)}
            required
          >
            {books.map((book) => (
              <option key={book.id} value={book.id}>
                {book.name} — {formatRupiah(balances[book.id] ?? 0)}
              </option>
            ))}
          </Select>
          <FieldError message={state.fieldErrors?.sourceBookId} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${uid}-destination`}>Ke buku</Label>
          <Select
            id={`${uid}-destination`}
            name="destinationBookId"
            value={destinationId}
            onChange={(event) => setDestinationId(event.target.value)}
            required
          >
            {destinations.map((book) => (
              <option key={book.id} value={book.id}>
                {book.name}
              </option>
            ))}
          </Select>
          <FieldError message={state.fieldErrors?.destinationBookId} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${uid}-date`}>Tanggal</Label>
        <Input
          id={`${uid}-date`}
          name="date"
          type="date"
          defaultValue={today}
          max={today}
          required
        />
        <FieldError message={state.fieldErrors?.date} />
      </div>

      <FormMessage state={state} />

      {exceeds || state.status === "warning" ? (
        <label className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <input
            type="checkbox"
            name="force"
            value="true"
            className="mt-0.5 size-5"
            checked={force}
            onChange={(event) => setForce(event.target.checked)}
          />
          Saya mengerti saldo sumber akan minus. Lanjutkan transfer.
        </label>
      ) : null}

      <Button
        type="submit"
        disabled={pending || !outId || !inId || (exceeds && !force)}
        className="min-h-11 w-full sm:w-auto"
      >
        {pending ? "Menyimpan…" : "Simpan transfer"}
      </Button>
    </form>
  );
}

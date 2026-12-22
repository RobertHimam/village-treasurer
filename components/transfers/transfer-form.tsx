"use client";

import {
  useActionState,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { CalendarDays } from "lucide-react";
import { createTransferAction } from "@/app/actions/transfers";
import { FieldError, FormMessage } from "@/components/form-message";
import { useWriteSuccess } from "@/components/shell/write-panel";
import { useEditedActionFields } from "@/hooks/use-edited-action-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { formatRupiah, parseRupiah } from "@/lib/domain/money";
import type { Book } from "@/lib/domain/types";
import { IDLE_STATE } from "@/lib/server/action-result";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { useActionSyncKey } from "@/hooks/use-action-sync-key";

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
  const { markEdited, fieldErrors, showMessage } =
    useEditedActionFields(state);
  const outId = useIdempotencyKey(state);
  const inId = useIdempotencyKey(state);
  const syncKey = useActionSyncKey(state);
  const uid = useId();
  const amountRef = useRef<HTMLInputElement>(null);

  const [sourceId, setSourceId] = useState(defaultSourceId);
  const [amount, setAmount] = useState("");
  const [force, setForce] = useState(false);
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(today);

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
      setAmount("");
      setForce(false);
      setDescription("");
      setDate(today);
    }
  }, [state, today]);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="outId" value={outId} />
      <input type="hidden" name="inId" value={inId} />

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
            className="h-12 pl-10 text-lg font-semibold tabular-nums"
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              markEdited("amount");
            }}
            aria-invalid={exceeds || Boolean(fieldErrors?.amount)}
            aria-describedby={`${uid}-amount-help`}
          />
        </div>
        <p id={`${uid}-amount-help`} className="text-[11px] text-muted-foreground">
          Saldo sumber saat ini {formatRupiah(sourceBalance)}.
        </p>
        {exceeds ? (
          <p className="text-[12.5px] text-amber">
            Nominal melebihi saldo sumber. Centang konfirmasi di bawah bila tetap
            dilanjutkan.
          </p>
        ) : null}
        <FieldError message={fieldErrors?.amount} />
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${uid}-description`}>Keterangan</Label>
        <Input
          id={`${uid}-description`}
          name="description"
          maxLength={200}
          placeholder="Contoh: Pinjaman kas DANSOS"
          required
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            markEdited("description");
          }}
        />
        <FieldError message={fieldErrors?.description} />
      </div>

      <div key={`books-${syncKey}`} className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${uid}-source`}>Dari buku</Label>
          <Select
            id={`${uid}-source`}
            name="sourceBookId"
            value={sourceId}
            onChange={(event) => {
              setSourceId(event.target.value);
              markEdited("sourceBookId", "destinationBookId");
            }}
            required
          >
            {books.map((book) => (
              <option key={book.id} value={book.id}>
                {book.name} — {formatRupiah(balances[book.id] ?? 0)}
              </option>
            ))}
          </Select>
          <FieldError message={fieldErrors?.sourceBookId} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${uid}-destination`}>Ke buku</Label>
          <Select
            id={`${uid}-destination`}
            name="destinationBookId"
            value={destinationId}
            onChange={(event) => {
              setDestinationId(event.target.value);
              markEdited("destinationBookId");
            }}
            required
          >
            {destinations.map((book) => (
              <option key={book.id} value={book.id}>
                {book.name}
              </option>
            ))}
          </Select>
          <FieldError message={fieldErrors?.destinationBookId} />
        </div>
      </div>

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
          />
        </div>
        <FieldError message={fieldErrors?.date} />
      </div>

      {showMessage ? <FormMessage state={state} /> : null}

      {exceeds || state.status === "warning" ? (
        <label className="flex items-start gap-2.5 rounded-xl border border-amber/25 bg-amber-soft p-3 text-[12.5px] text-amber">
          <input
            key={`force-${syncKey}`}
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

      <div className="space-y-2">
        <Button
          type="submit"
          disabled={pending || !outId || !inId || (exceeds && !force)}
          className="min-h-11 w-full text-base"
        >
          {pending ? "Menyimpan…" : "Simpan transfer"}
        </Button>
        <p className="text-center text-[11px] text-muted-foreground">
          Data ditulis ke spreadsheet · kunci tulis aktif
        </p>
      </div>
    </form>
  );
}

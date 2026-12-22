"use client";

import { useActionState, useEffect, useState } from "react";
import type { ActionState } from "@/lib/server/action-result";
import {
  BookOpen,
  Flag,
  HeartHandshake,
  Pencil,
  Trash2,
  Wallet,
} from "lucide-react";
import { deleteBookAction, updateBookAction } from "@/app/actions/books";
import { FieldError, FormMessage } from "@/components/form-message";
import {
  useClearWriteSuccess,
  useLatestMutationFeedback,
  useWriteClearSuccess,
  useWriteResetSignal,
} from "@/components/shell/write-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TableCell, TableRow } from "@/components/ui/table";
import { formatRupiah } from "@/lib/domain/money";
import type { Book } from "@/lib/domain/types";
import { IDLE_STATE } from "@/lib/server/action-result";
import { cn } from "@/lib/utils";

interface Props {
  book: Book;
  balance: number;
  transactionCount: number;
  canWrite: boolean;
  index?: number;
}

const ICONS = [Wallet, HeartHandshake, Flag, BookOpen];
const TONES = [
  "bg-blue-soft text-blue",
  "bg-emerald-soft text-emerald",
  "bg-amber-soft text-amber",
  "bg-rose-soft text-rose",
];

interface RowState {
  editing: boolean;
  setEditing: (next: boolean) => void;
  updateState: ActionState;
  updateAction: (formData: FormData) => void;
  updating: boolean;
  deleteState: ActionState;
  deleteAction: (formData: FormData) => void;
  deleting: boolean;
  visibleUpdate: ActionState | null;
  visibleDelete: ActionState | null;
  dismiss: () => void;
  statusLabel: string;
}

function useBookRowState(book: Book): RowState {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction, updating] = useActionState(
    updateBookAction,
    IDLE_STATE,
  );
  const [deleteState, deleteAction, deleting] = useActionState(
    deleteBookAction,
    IDLE_STATE,
  );
  const [dismissed, setDismissed] = useState<ActionState | null>(null);
  useClearWriteSuccess(updateState);
  useClearWriteSuccess(deleteState);
  const latestFeedback = useLatestMutationFeedback(updateState, deleteState);

  useEffect(() => {
    if (updateState.status === "success") setEditing(false);
  }, [updateState]);

  const visibleFeedback =
    latestFeedback && dismissed !== latestFeedback ? latestFeedback : null;
  const visibleUpdate = visibleFeedback === updateState ? updateState : null;
  const visibleDelete = visibleFeedback === deleteState ? deleteState : null;

  return {
    editing,
    setEditing,
    updateState,
    updateAction,
    updating,
    deleteState,
    deleteAction,
    deleting,
    visibleUpdate,
    visibleDelete,
    dismiss: () => setDismissed(visibleUpdate ?? visibleDelete ?? null),
    statusLabel: book.active ? "Aktif" : "Nonaktif",
  };
}

/** The edit form and its feedback, shared by the table row and the phone card. */
function BookEditForm({
  book,
  transactionCount,
  state,
}: {
  book: Book;
  transactionCount: number;
  state: RowState;
}) {
  const clearSuccess = useWriteClearSuccess();
  return (
    <form
      action={state.updateAction}
      onSubmit={() => clearSuccess()}
      className="space-y-3 py-2"
    >
      <input type="hidden" name="id" value={book.id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={`book-name-${book.id}`}>Nama</Label>
          <Input
            id={`book-name-${book.id}`}
            name="name"
            defaultValue={book.name}
            maxLength={80}
            required
          />
          <FieldError message={state.updateState.fieldErrors?.name} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`book-tab-${book.id}`}>Tab</Label>
          <Input
            id={`book-tab-${book.id}`}
            name="tab"
            defaultValue={book.tab}
            maxLength={60}
            disabled={transactionCount > 0}
          />
          <FieldError message={state.updateState.fieldErrors?.tab} />
          {transactionCount > 0 ? (
            <p className="text-[11px] text-muted-foreground">
              Tab terkunci karena buku sudah punya transaksi.
            </p>
          ) : null}
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor={`book-desc-${book.id}`}>Deskripsi</Label>
        <Input
          id={`book-desc-${book.id}`}
          name="description"
          defaultValue={book.description}
          maxLength={300}
        />
      </div>
      <label className="flex min-h-11 items-center gap-2 text-[13px]">
        <input type="checkbox" name="active" defaultChecked={book.active} />
        Aktif (bisa dipilih untuk transaksi baru)
      </label>
      <FormMessage state={state.updateState} />
      <div className="flex gap-2">
        <Button type="submit" disabled={state.updating} className="min-h-11">
          {state.updating ? "Menyimpan…" : "Simpan"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => state.setEditing(false)}
          className="min-h-11"
        >
          Batal
        </Button>
      </div>
    </form>
  );
}

function BookActions({
  book,
  transactionCount,
  canWrite,
  state,
}: {
  book: Book;
  transactionCount: number;
  canWrite: boolean;
  state: RowState;
}) {
  const clearSuccess = useWriteClearSuccess();
  if (!canWrite) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  return (
    <div className="flex justify-end gap-1">
      <Button
        type="button"
        variant="ghost"
        onClick={() => state.setEditing(!state.editing)}
        aria-label={`Edit buku ${book.name}`}
        className="min-h-11 min-w-11"
      >
        <Pencil />
        <span className="sr-only">Edit</span>
      </Button>
      <form
        action={state.deleteAction}
        onSubmit={(event) => {
          if (!window.confirm(`Hapus buku ${book.name}?`)) {
            event.preventDefault();
            return;
          }
          clearSuccess();
        }}
      >
        <input type="hidden" name="id" value={book.id} />
        <Button
          type="submit"
          variant="ghost"
          disabled={state.deleting || transactionCount > 0}
          aria-label={`Hapus buku ${book.name}`}
          title={
            transactionCount > 0
              ? "Buku dengan transaksi tidak bisa dihapus; nonaktifkan saja."
              : "Hapus buku"
          }
          className="min-h-11 min-w-11 text-muted-foreground hover:text-rose"
        >
          <Trash2 />
          <span className="sr-only">Hapus</span>
        </Button>
      </form>
    </div>
  );
}

function BusyMessage({ state }: { state: RowState }) {
  if (!state.visibleUpdate && !state.visibleDelete) return null;
  return (
    <div className="space-y-1">
      {state.visibleUpdate ? <FormMessage state={state.visibleUpdate} /> : null}
      {state.visibleDelete ? <FormMessage state={state.visibleDelete} /> : null}
      <Button
        type="button"
        variant="ghost"
        className="min-h-11"
        onClick={state.dismiss}
      >
        Tutup pesan
      </Button>
    </div>
  );
}

/** Desktop table row. */
export function BookRow(props: Props) {
  const resetSignal = useWriteResetSignal();
  return <BookRowInner key={resetSignal} {...props} />;
}

function BookRowInner({
  book,
  balance,
  transactionCount,
  canWrite,
  index = 0,
}: Props) {
  const state = useBookRowState(book);
  const Icon = ICONS[index % ICONS.length] ?? Wallet;
  const tone = TONES[index % TONES.length] ?? TONES[0];

  return (
    <>
      <TableRow>
        <TableCell className="font-semibold text-ink">
          <span className="flex items-center gap-2.5">
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-lg",
                tone,
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
            </span>
            {book.name}
          </span>
        </TableCell>
        <TableCell className="font-mono text-[11px] text-muted-foreground">
          {book.tab}
        </TableCell>
        <TableCell className="max-w-[16rem] truncate" title={book.description}>
          {book.description || "—"}
        </TableCell>
        <TableCell>
          <Badge variant={book.active ? "default" : "secondary"}>
            {state.statusLabel}
          </Badge>
        </TableCell>
        <TableCell className="text-right font-semibold tabular-nums">
          {formatRupiah(balance)}
        </TableCell>
        <TableCell className="text-right tabular-nums">
          {transactionCount}
        </TableCell>
        <TableCell>
          <BookActions
            book={book}
            transactionCount={transactionCount}
            canWrite={canWrite}
            state={state}
          />
        </TableCell>
      </TableRow>

      {state.editing ? (
        <TableRow>
          <TableCell colSpan={canWrite ? 7 : 6} className="bg-muted/40">
            <BookEditForm
              book={book}
              transactionCount={transactionCount}
              state={state}
            />
          </TableCell>
        </TableRow>
      ) : null}

      {state.visibleUpdate || state.visibleDelete ? (
        <TableRow>
          <TableCell colSpan={canWrite ? 7 : 6}>
            <BusyMessage state={state} />
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}

/** Phone card, same data and actions without a horizontal scroll. */
export function BookCard(props: Props) {
  const resetSignal = useWriteResetSignal();
  return <BookCardInner key={resetSignal} {...props} />;
}

function BookCardInner({
  book,
  balance,
  transactionCount,
  canWrite,
  index = 0,
}: Props) {
  const state = useBookRowState(book);
  const Icon = ICONS[index % ICONS.length] ?? Wallet;
  const tone = TONES[index % TONES.length] ?? TONES[0];

  return (
    <li className="space-y-3 rounded-xl border border-line/80 bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl",
              tone,
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-ink">
              {book.name}
            </p>
            <p className="truncate text-[10px] text-muted-foreground">
              {book.tab} ·{" "}
              {book.active ? `${transactionCount} transaksi` : "nonaktif"}
            </p>
          </div>
        </div>
        {book.active ? null : <Badge variant="secondary">Nonaktif</Badge>}
      </div>

      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[11px] text-muted-foreground">Saldo</span>
        <span className="text-[15px] font-bold tabular-nums text-ink">
          {formatRupiah(balance)}
        </span>
      </div>

      {book.description ? (
        <p className="text-[11px] text-muted-foreground">{book.description}</p>
      ) : null}

      <BookActions
        book={book}
        transactionCount={transactionCount}
        canWrite={canWrite}
        state={state}
      />

      {state.editing ? (
        <div className="rounded-xl border border-line bg-muted/40 p-3">
          <BookEditForm
            book={book}
            transactionCount={transactionCount}
            state={state}
          />
        </div>
      ) : null}

      <BusyMessage state={state} />
    </li>
  );
}

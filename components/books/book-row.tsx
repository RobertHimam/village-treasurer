"use client";

import { useActionState, useEffect, useState } from "react";
import type { ActionState } from "@/lib/server/action-result";
import { Pencil, Trash2 } from "lucide-react";
import { deleteBookAction, updateBookAction } from "@/app/actions/books";
import { FieldError, FormMessage } from "@/components/form-message";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TableCell, TableRow } from "@/components/ui/table";
import { formatRupiah } from "@/lib/domain/money";
import type { Book } from "@/lib/domain/types";
import { IDLE_STATE } from "@/lib/server/action-result";

interface Props {
  book: Book;
  balance: number;
  transactionCount: number;
  canWrite: boolean;
}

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

  useEffect(() => {
    if (updateState.status === "success") setEditing(false);
  }, [updateState]);

  const visibleUpdate =
    updateState.status !== "idle" && dismissed !== updateState
      ? updateState
      : null;
  const visibleDelete =
    deleteState.status !== "idle" && dismissed !== deleteState
      ? deleteState
      : null;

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
  return (
    <form action={state.updateAction} className="space-y-3 py-2">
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
            <p className="text-xs text-muted-foreground">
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
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={book.active} />
        Aktif (bisa dipilih untuk transaksi baru)
      </label>
      <FormMessage state={state.updateState} />
      <div className="flex gap-2">
        <Button type="submit" disabled={state.updating}>
          {state.updating ? "Menyimpan…" : "Simpan"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => state.setEditing(false)}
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
        <span className="hidden sm:inline">Edit</span>
      </Button>
      <form
        action={state.deleteAction}
        onSubmit={(event) => {
          if (!window.confirm(`Hapus buku ${book.name}?`)) {
            event.preventDefault();
          }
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
          className="min-h-11 min-w-11"
        >
          <Trash2 />
          <span className="hidden sm:inline">Hapus</span>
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
export function BookRow({ book, balance, transactionCount, canWrite }: Props) {
  const state = useBookRowState(book);

  return (
    <>
      <TableRow>
        <TableCell className="font-medium">{book.name}</TableCell>
        <TableCell className="font-mono text-xs">{book.tab}</TableCell>
        <TableCell className="max-w-[16rem] truncate" title={book.description}>
          {book.description || "—"}
        </TableCell>
        <TableCell>
          <Badge variant={book.active ? "default" : "secondary"}>
            {state.statusLabel}
          </Badge>
        </TableCell>
        <TableCell className="text-right tabular-nums">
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
          <TableCell colSpan={7} className="bg-muted/40">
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
          <TableCell colSpan={7}>
            <BusyMessage state={state} />
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}

/** Phone card, same data and actions without a horizontal scroll. */
export function BookCard({ book, balance, transactionCount, canWrite }: Props) {
  const state = useBookRowState(book);

  return (
    <li className="space-y-3 rounded-md border border-border bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{book.name}</p>
          <p className="truncate font-mono text-xs text-muted-foreground">
            {book.tab}
          </p>
        </div>
        <Badge variant={book.active ? "default" : "secondary"}>
          {state.statusLabel}
        </Badge>
      </div>

      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Saldo</dt>
          <dd className="font-semibold tabular-nums">{formatRupiah(balance)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Transaksi</dt>
          <dd className="font-semibold tabular-nums">{transactionCount}</dd>
        </div>
      </dl>

      {book.description ? (
        <p className="text-xs text-muted-foreground">{book.description}</p>
      ) : null}

      <BookActions
        book={book}
        transactionCount={transactionCount}
        canWrite={canWrite}
        state={state}
      />

      {state.editing ? (
        <div className="rounded-md border border-border bg-muted/40 p-3">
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

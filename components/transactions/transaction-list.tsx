"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import {
  deleteTransactionAction,
  updateTransactionAction,
} from "@/app/actions/transactions";
import { FieldError, FormMessage } from "@/components/form-message";
import {
  useClearWriteSuccess,
  useLatestMutationFeedback,
  useWriteClearSuccess,
} from "@/components/shell/write-panel";
import { useActionSyncKey } from "@/hooks/use-action-sync-key";
import { useEditedActionFields } from "@/hooks/use-edited-action-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateID } from "@/lib/domain/date";
import { formatRupiah } from "@/lib/domain/money";
import type { LedgerRow } from "@/lib/domain/types";
import type { TransferStatus } from "@/lib/sheets/service";
import { IDLE_STATE, type ActionState } from "@/lib/server/action-result";
import { cn } from "@/lib/utils";

interface Props {
  rows: LedgerRow[];
  bookId: string;
  today: string;
  canWrite: boolean;
  transfers: Record<string, TransferStatus>;
}

function amountLabel(row: LedgerRow): { text: string; className: string } {
  if (row.amountIn > 0) {
    return {
      text: `+${formatRupiah(row.amountIn)}`,
      className: "text-emerald",
    };
  }
  return {
    text: `-${formatRupiah(row.amountOut)}`,
    className: "text-rose",
  };
}

function TransactionEditForm({
  row,
  bookId,
  today,
  updateState,
  updateAction,
  updating,
  clearSuccess,
  onCancel,
}: {
  row: LedgerRow;
  bookId: string;
  today: string;
  updateState: ActionState;
  updateAction: (formData: FormData) => void;
  updating: boolean;
  clearSuccess: () => void;
  onCancel: () => void;
}) {
  const { markEdited, fieldErrors } = useEditedActionFields(updateState);
  const syncKey = useActionSyncKey(updateState);
  const uid = useId();
  const [date, setDate] = useState(row.date);
  const [type, setType] = useState<"in" | "out">(
    row.amountOut > 0 ? "out" : "in",
  );
  const [amount, setAmount] = useState(
    String(row.amountIn || row.amountOut),
  );
  const [description, setDescription] = useState(row.description);

  return (
    <div className="rounded-xl border border-blue/20 bg-blue-soft/60 p-4">
      <h3 className="mb-3 text-sm font-bold text-ink">
        Edit transaksi {formatDateID(row.date)}
      </h3>
      <form
        action={updateAction}
        onSubmit={() => clearSuccess()}
        className="space-y-3"
      >
        <input type="hidden" name="id" value={row.id} />
        <input type="hidden" name="bookId" value={bookId} />
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor={`${uid}-edit-date`}>Tanggal</Label>
            <Input
              id={`${uid}-edit-date`}
              name="date"
              type="date"
              value={date}
              max={today}
              required
              onChange={(event) => {
                setDate(event.target.value);
                markEdited("date");
              }}
              aria-invalid={Boolean(fieldErrors?.date)}
            />
            <FieldError message={fieldErrors?.date} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${uid}-edit-type`}>Jenis</Label>
            <Select
              key={`edit-type-${syncKey}`}
              id={`${uid}-edit-type`}
              name="type"
              value={type}
              onChange={(event) => {
                setType(event.target.value as "in" | "out");
                markEdited("type");
              }}
            >
              <option value="in">Masuk</option>
              <option value="out">Keluar</option>
            </Select>
            <FieldError message={fieldErrors?.type} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${uid}-edit-amount`}>Nominal</Label>
            <Input
              id={`${uid}-edit-amount`}
              name="amount"
              inputMode="numeric"
              value={amount}
              required
              className="tabular-nums"
              onChange={(event) => {
                setAmount(event.target.value);
                markEdited("amount");
              }}
              aria-invalid={Boolean(fieldErrors?.amount)}
              aria-describedby={
                fieldErrors?.amount ? `${uid}-edit-amount-error` : undefined
              }
            />
            <div id={`${uid}-edit-amount-error`}>
              <FieldError message={fieldErrors?.amount} />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${uid}-edit-description`}>Keterangan</Label>
            <Input
              id={`${uid}-edit-description`}
              name="description"
              value={description}
              maxLength={200}
              required
              onChange={(event) => {
                setDescription(event.target.value);
                markEdited("description");
              }}
              aria-invalid={Boolean(fieldErrors?.description)}
              aria-describedby={
                fieldErrors?.description
                  ? `${uid}-edit-description-error`
                  : undefined
              }
            />
            <div id={`${uid}-edit-description-error`}>
              <FieldError message={fieldErrors?.description} />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={updating} className="min-h-11">
            {updating ? "Menyimpan…" : "Simpan perubahan"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={onCancel}
          >
            Batal
          </Button>
        </div>
      </form>
    </div>
  );
}

export function TransactionList({
  rows,
  bookId,
  today,
  canWrite,
  transfers,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBaseline, setEditBaseline] = useState<ActionState>(IDLE_STATE);
  const [updateState, updateAction, updating] = useActionState(
    updateTransactionAction,
    IDLE_STATE,
  );
  const [deleteState, deleteAction, deleting] = useActionState(
    deleteTransactionAction,
    IDLE_STATE,
  );
  useClearWriteSuccess(updateState);
  useClearWriteSuccess(deleteState);
  const clearSuccess = useWriteClearSuccess();
  const latestFeedback = useLatestMutationFeedback(updateState, deleteState);
  const topFeedback =
    latestFeedback === updateState && latestFeedback.status === "error"
      ? null
      : latestFeedback;

  useEffect(() => {
    if (updateState.status === "success") setEditingId(null);
  }, [updateState]);

  function openEditor(row: LedgerRow) {
    setEditBaseline(updateState);
    setEditingId(row.id);
  }

  const editingRow = editingId
    ? rows.find((row) => row.id === editingId) ?? null
    : null;
  const lastRowNumber = rows.reduce(
    (max, row) => Math.max(max, row.rowNumber),
    0,
  );

  if (rows.length === 0) {
    return (
      <p className="rounded-xl border border-line bg-muted/40 px-4 py-8 text-center text-[12.5px] text-muted-foreground">
        Belum ada transaksi di buku ini.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {topFeedback ? <FormMessage state={topFeedback} /> : null}

      {editingRow ? (
        <TransactionEditForm
          key={editingRow.id}
          row={editingRow}
          bookId={bookId}
          today={today}
          updateState={updateState === editBaseline ? IDLE_STATE : updateState}
          updateAction={updateAction}
          updating={updating}
          clearSuccess={clearSuccess}
          onCancel={() => setEditingId(null)}
        />
      ) : null}

      {/* Desktop table */}
      <div className="hidden sm:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tanggal</TableHead>
              <TableHead>Keterangan</TableHead>
              <TableHead className="text-right">Pemasukan</TableHead>
              <TableHead className="text-right">Pengeluaran</TableHead>
              <TableHead className="text-right">Saldo</TableHead>
              {canWrite ? (
                <TableHead className="text-right">Aksi</TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const transfer = transfers[row.id];
              const readOnly = !row.id;
              const isLast = row.rowNumber === lastRowNumber;
              const canDelete =
                canWrite &&
                !readOnly &&
                isLast &&
                (!transfer || transfer.deletable);
              return (
                <TableRow key={row.id || `row-${row.rowNumber}`}>
                  <TableCell className="text-muted-foreground tabular-nums">
                    {row.date ? formatDateID(row.date) : "—"}
                  </TableCell>
                  <TableCell className="max-w-[22rem]">
                    <span
                      className="line-clamp-2 font-medium text-ink"
                      title={row.description}
                    >
                      {row.description || "—"}
                    </span>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {transfer ? (
                        <Badge variant="outline">Transfer</Badge>
                      ) : null}
                      {transfer && !transfer.complete ? (
                        <Badge variant="destructive">
                          Transfer belum lengkap
                        </Badge>
                      ) : null}
                      {readOnly ? (
                        <Badge variant="secondary">Baris lama</Badge>
                      ) : null}
                    </div>
                    {transfer && !transfer.complete ? (
                      <p className="mt-1 text-[11px] text-rose">
                        Pasangannya tidak ada. Hapus baris ini untuk
                        membersihkannya.
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums text-emerald">
                    {row.amountIn > 0 ? formatRupiah(row.amountIn) : "—"}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums text-rose">
                    {row.amountOut > 0 ? formatRupiah(row.amountOut) : "—"}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right font-bold tabular-nums",
                      row.balance < 0 ? "text-rose" : "text-ink",
                    )}
                  >
                    {formatRupiah(row.balance)}
                    {row.balance < 0 ? (
                      <span className="ml-1 text-xs">(minus)</span>
                    ) : null}
                  </TableCell>
                  {canWrite ? (
                    <TableCell>
                      {readOnly ? (
                        <span className="text-[11px] text-muted-foreground">
                          Baris lama
                        </span>
                      ) : (
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditor(row)}
                            aria-label={`Edit transaksi ${row.description}`}
                            disabled={Boolean(transfer)}
                            title={
                              transfer
                                ? "Transfer tidak bisa diedit; hapus lalu buat ulang."
                                : "Edit transaksi"
                            }
                            className="min-h-11 min-w-11"
                          >
                            <Pencil />
                          </Button>
                          <form
                            action={deleteAction}
                            onSubmit={(event) => {
                              const message = transfer
                                ? transfer.complete
                                  ? `Hapus transfer ini beserta pasangannya di ${transfer.otherBookName}?`
                                  : "Transfer ini belum lengkap. Hapus baris ini untuk membersihkannya?"
                                : "Hapus transaksi terakhir ini?";
                              if (!window.confirm(message)) {
                                event.preventDefault();
                                return;
                              }
                              clearSuccess();
                            }}
                          >
                            <input type="hidden" name="id" value={row.id} />
                            <input
                              type="hidden"
                              name="bookId"
                              value={bookId}
                            />
                            <Button
                              type="submit"
                              variant="ghost"
                              size="icon"
                              disabled={!canDelete || deleting}
                              aria-label={`Hapus transaksi ${row.description}`}
                              title={
                                transfer && !transfer.deletable
                                  ? `Transfer tidak bisa dihapus karena pasangannya di ${transfer.otherBookName} bukan baris terakhir.`
                                  : !isLast
                                    ? "Hanya transaksi terakhir yang boleh dihapus"
                                    : "Hapus transaksi"
                              }
                              className="min-h-11 min-w-11 text-muted-foreground hover:text-rose"
                            >
                              <Trash2 />
                            </Button>
                          </form>
                        </div>
                      )}
                    </TableCell>
                  ) : null}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Phone cards */}
      <ul className="space-y-2 sm:hidden">
        {rows.map((row) => {
          const transfer = transfers[row.id];
          const readOnly = !row.id;
          const isLast = row.rowNumber === lastRowNumber;
          const canDelete =
            canWrite &&
            !readOnly &&
            isLast &&
            (!transfer || transfer.deletable);
          const amount = amountLabel(row);
          const category = transfer
            ? "Transfer"
            : row.amountIn > 0
              ? "Pemasukan"
              : "Pengeluaran";
          return (
            <li
              key={row.id || `row-${row.rowNumber}`}
              className="rounded-xl border border-line/80 bg-card p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="line-clamp-2 text-[12.5px] font-semibold text-ink">
                    {row.description || "—"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                    {row.date ? formatDateID(row.date) : "—"} · {category}
                  </p>
                </div>
                <p
                  className={cn(
                    "shrink-0 text-[12.5px] font-bold tabular-nums",
                    amount.className,
                  )}
                >
                  {amount.text}
                </p>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <p
                  className={cn(
                    "text-[11px] text-muted-foreground tabular-nums",
                    row.balance < 0 && "text-rose",
                  )}
                >
                  Saldo {formatRupiah(row.balance)}
                  {row.balance < 0 ? " (minus)" : ""}
                </p>
                <div className="flex flex-wrap gap-1">
                  {transfer ? (
                    <Badge variant="outline">Transfer</Badge>
                  ) : null}
                  {transfer && !transfer.complete ? (
                    <Badge variant="destructive">Transfer belum lengkap</Badge>
                  ) : null}
                  {readOnly ? (
                    <Badge variant="secondary">Baris lama</Badge>
                  ) : null}
                </div>
              </div>
              {transfer && !transfer.complete ? (
                <p className="mt-1 text-[11px] text-rose">
                  Pasangannya tidak ada. Hapus baris ini untuk membersihkannya.
                </p>
              ) : null}
              {canWrite && !readOnly ? (
                <div className="mt-2 flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 flex-1"
                    onClick={() => openEditor(row)}
                    disabled={Boolean(transfer)}
                  >
                    <Pencil /> Edit
                  </Button>
                  <form
                    action={deleteAction}
                    className="flex-1"
                    onSubmit={(event) => {
                      const message = transfer
                        ? transfer.complete
                          ? `Hapus transfer ini beserta pasangannya di ${transfer.otherBookName}?`
                          : "Transfer ini belum lengkap. Hapus baris ini untuk membersihkannya?"
                        : "Hapus transaksi terakhir ini?";
                      if (!window.confirm(message)) {
                        event.preventDefault();
                        return;
                      }
                      clearSuccess();
                    }}
                  >
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="bookId" value={bookId} />
                    <Button
                      type="submit"
                      variant="outline"
                      className="min-h-11 w-full"
                      disabled={!canDelete || deleting}
                    >
                      <Trash2 /> Hapus
                    </Button>
                  </form>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

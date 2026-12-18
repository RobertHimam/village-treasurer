"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import {
  deleteTransactionAction,
  updateTransactionAction,
} from "@/app/actions/transactions";
import { FieldError, FormMessage } from "@/components/form-message";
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
import { IDLE_STATE } from "@/lib/server/action-result";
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
      className: "text-emerald-700",
    };
  }
  return {
    text: `-${formatRupiah(row.amountOut)}`,
    className: "text-rose-700",
  };
}

export function TransactionList({
  rows,
  bookId,
  today,
  canWrite,
  transfers,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [updateState, updateAction, updating] = useActionState(
    updateTransactionAction,
    IDLE_STATE,
  );
  const [deleteState, deleteAction, deleting] = useActionState(
    deleteTransactionAction,
    IDLE_STATE,
  );
  const uid = useId();

  useEffect(() => {
    if (updateState.status === "success") setEditingId(null);
  }, [updateState]);

  const editingRow = editingId
    ? rows.find((row) => row.id === editingId) ?? null
    : null;
  // `rows` arrives newest-first, so take the maximum row number.
  const lastRowNumber = rows.reduce(
    (max, row) => Math.max(max, row.rowNumber),
    0,
  );

  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Belum ada transaksi di buku ini.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {updateState.status !== "idle" && updateState.status !== "error" ? (
        <FormMessage state={updateState} />
      ) : null}
      {deleteState.status !== "idle" ? (
        <FormMessage state={deleteState} />
      ) : null}

      {editingRow ? (
        <div className="rounded-md border border-l-4 border-l-secondary bg-muted/40 p-4">
          <h3 className="mb-3 text-sm font-semibold">
            Edit transaksi {formatDateID(editingRow.date)}
          </h3>
          <form action={updateAction} className="space-y-3">
            <input type="hidden" name="id" value={editingRow.id} />
            <input type="hidden" name="bookId" value={bookId} />
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor={`${uid}-edit-date`}>Tanggal</Label>
                <Input
                  id={`${uid}-edit-date`}
                  name="date"
                  type="date"
                  defaultValue={editingRow.date}
                  max={today}
                  required
                />
                <FieldError message={updateState.fieldErrors?.date} />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${uid}-edit-type`}>Jenis</Label>
                <Select
                  id={`${uid}-edit-type`}
                  name="type"
                  defaultValue={editingRow.amountOut > 0 ? "out" : "in"}
                >
                  <option value="in">Masuk</option>
                  <option value="out">Keluar</option>
                </Select>
                <FieldError message={updateState.fieldErrors?.type} />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${uid}-edit-amount`}>Nominal</Label>
                <Input
                  id={`${uid}-edit-amount`}
                  name="amount"
                  inputMode="numeric"
                  defaultValue={String(
                    editingRow.amountIn || editingRow.amountOut,
                  )}
                  required
                />
                <FieldError message={updateState.fieldErrors?.amount} />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${uid}-edit-description`}>Keterangan</Label>
                <Input
                  id={`${uid}-edit-description`}
                  name="description"
                  defaultValue={editingRow.description}
                  maxLength={200}
                  required
                />
                <FieldError message={updateState.fieldErrors?.description} />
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
                onClick={() => setEditingId(null)}
              >
                Batal
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Desktop table */}
      <div className="hidden sm:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tanggal</TableHead>
              <TableHead>Keterangan</TableHead>
              <TableHead className="text-right">Masuk</TableHead>
              <TableHead className="text-right">Keluar</TableHead>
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
                  <TableCell className="tabular-nums">
                    {row.date ? formatDateID(row.date) : "—"}
                  </TableCell>
                  <TableCell className="max-w-[18rem]">
                    <span className="line-clamp-2" title={row.description}>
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
                        <Badge variant="secondary">Hanya baca</Badge>
                      ) : null}
                    </div>
                    {transfer && !transfer.complete ? (
                      <p className="mt-1 text-xs text-destructive">
                        Pasangannya tidak ada. Hapus baris ini untuk
                        membersihkannya.
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-emerald-700">
                    {row.amountIn > 0 ? formatRupiah(row.amountIn) : "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-rose-700">
                    {row.amountOut > 0 ? formatRupiah(row.amountOut) : "—"}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right font-medium tabular-nums",
                      row.balance < 0 && "text-destructive",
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
                        <span className="text-xs text-muted-foreground">
                          Baris lama
                        </span>
                      ) : (
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setEditingId(row.id)}
                            aria-label={`Edit transaksi ${row.description}`}
                            disabled={Boolean(transfer)}
                            title={
                              transfer
                                ? "Transfer tidak bisa diedit; hapus lalu buat ulang."
                                : "Edit transaksi"
                            }
                          >
                            <Pencil />
                            <span className="hidden sm:inline">Edit</span>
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
                              }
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
                              size="sm"
                              disabled={!canDelete || deleting}
                              aria-label={`Hapus transaksi ${row.description}`}
                              title={
                                transfer && !transfer.deletable
                                  ? `Transfer tidak bisa dihapus karena pasangannya di ${transfer.otherBookName} bukan baris terakhir.`
                                  : !isLast
                                    ? "Hanya transaksi terakhir yang boleh dihapus"
                                    : "Hapus transaksi"
                              }
                            >
                              <Trash2 />
                              <span className="hidden sm:inline">Hapus</span>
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
          return (
            <li
              key={row.id || `row-${row.rowNumber}`}
              className={cn(
                "rounded-md border border-l-4 p-3",
                row.amountIn > 0 ? "border-l-emerald-600" : "border-l-rose-600",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {row.date ? formatDateID(row.date) : "—"}
                  </p>
                  <p className="line-clamp-2 text-sm font-medium">
                    {row.description || "—"}
                  </p>
                </div>
                <p
                  className={cn(
                    "shrink-0 text-sm font-semibold tabular-nums",
                    amount.className,
                  )}
                >
                  {amount.text}
                </p>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <p
                  className={cn(
                    "text-xs tabular-nums text-muted-foreground",
                    row.balance < 0 && "text-destructive",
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
                    <Badge variant="secondary">Hanya baca</Badge>
                  ) : null}
                </div>
              </div>
              {transfer && !transfer.complete ? (
                <p className="mt-1 text-xs text-destructive">
                  Pasangannya tidak ada. Hapus baris ini untuk membersihkannya.
                </p>
              ) : null}
              {canWrite && !readOnly ? (
                <div className="mt-2 flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 flex-1"
                    onClick={() => setEditingId(row.id)}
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
                      if (!window.confirm(message)) event.preventDefault();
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

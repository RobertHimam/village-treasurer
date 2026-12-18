"use client";

import { useActionState, useEffect, useState } from "react";
import type { ActionState } from "@/lib/server/action-result";
import { Pencil, Trash2 } from "lucide-react";
import {
  deleteHouseholdAction,
  updateHouseholdAction,
} from "@/app/actions/kk";
import { FieldError, FormMessage } from "@/components/form-message";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TableCell, TableRow } from "@/components/ui/table";
import { formatDateID } from "@/lib/domain/date";
import type { Household } from "@/lib/domain/types";
import { IDLE_STATE } from "@/lib/server/action-result";

interface Props {
  household: Household;
  today: string;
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
}

function useHouseholdRowState(): RowState {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction, updating] = useActionState(
    updateHouseholdAction,
    IDLE_STATE,
  );
  const [deleteState, deleteAction, deleting] = useActionState(
    deleteHouseholdAction,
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
  };
}

function HouseholdEditForm({
  household,
  today,
  state,
}: {
  household: Household;
  today: string;
  state: RowState;
}) {
  return (
    <form action={state.updateAction} className="space-y-3 py-2">
      <input type="hidden" name="id" value={household.id} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor={`kk-no-${household.id}`}>Nomor rumah</Label>
          <Input
            id={`kk-no-${household.id}`}
            name="houseNo"
            defaultValue={household.houseNo}
            maxLength={30}
            required
          />
          <FieldError message={state.updateState.fieldErrors?.houseNo} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`kk-name-${household.id}`}>Kepala keluarga</Label>
          <Input
            id={`kk-name-${household.id}`}
            name="headName"
            defaultValue={household.headName}
            maxLength={100}
            required
          />
          <FieldError message={state.updateState.fieldErrors?.headName} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`kk-joined-${household.id}`}>Tanggal mulai</Label>
          <Input
            id={`kk-joined-${household.id}`}
            name="joinedOn"
            type="date"
            defaultValue={household.joinedOn}
            max={today}
          />
          <FieldError message={state.updateState.fieldErrors?.joinedOn} />
        </div>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={household.active} />
        Aktif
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

function HouseholdActions({
  household,
  canWrite,
  state,
}: {
  household: Household;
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
        aria-label={`Edit KK ${household.houseNo}`}
        className="min-h-11 min-w-11"
      >
        <Pencil />
        <span className="hidden sm:inline">Edit</span>
      </Button>
      <form
        action={state.deleteAction}
        onSubmit={(event) => {
          if (
            !window.confirm(
              `Hapus KK ${household.houseNo}? KK yang sudah punya pembayaran tidak bisa dihapus.`,
            )
          ) {
            event.preventDefault();
          }
        }}
      >
        <input type="hidden" name="id" value={household.id} />
        <Button
          type="submit"
          variant="ghost"
          disabled={state.deleting}
          aria-label={`Hapus KK ${household.houseNo}`}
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
export function HouseholdRow({ household, today, canWrite }: Props) {
  const state = useHouseholdRowState();

  return (
    <>
      <TableRow>
        <TableCell className="font-medium">{household.houseNo}</TableCell>
        <TableCell>{household.headName}</TableCell>
        <TableCell>
          <Badge variant={household.active ? "default" : "secondary"}>
            {household.active ? "Aktif" : "Nonaktif"}
          </Badge>
        </TableCell>
        <TableCell className="tabular-nums">
          {household.joinedOn ? formatDateID(household.joinedOn) : "—"}
        </TableCell>
        <TableCell>
          <HouseholdActions
            household={household}
            canWrite={canWrite}
            state={state}
          />
        </TableCell>
      </TableRow>

      {state.editing ? (
        <TableRow>
          <TableCell colSpan={5} className="bg-muted/40">
            <HouseholdEditForm
              household={household}
              today={today}
              state={state}
            />
          </TableCell>
        </TableRow>
      ) : null}

      {state.visibleUpdate || state.visibleDelete ? (
        <TableRow>
          <TableCell colSpan={5}>
            <BusyMessage state={state} />
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}

/** Phone card, same data and actions without a horizontal scroll. */
export function HouseholdCard({
  household,
  today,
  canWrite,
}: Props) {
  const state = useHouseholdRowState();

  return (
    <li className="space-y-3 rounded-md border border-border bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold">
            {household.houseNo} — {household.headName}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            Mulai {household.joinedOn ? formatDateID(household.joinedOn) : "—"}
          </p>
        </div>
        <Badge variant={household.active ? "default" : "secondary"}>
          {household.active ? "Aktif" : "Nonaktif"}
        </Badge>
      </div>

      <HouseholdActions
        household={household}
        canWrite={canWrite}
        state={state}
      />

      {state.editing ? (
        <div className="rounded-md border border-border bg-muted/40 p-3">
          <HouseholdEditForm
            household={household}
            today={today}
            state={state}
          />
        </div>
      ) : null}

      <BusyMessage state={state} />
    </li>
  );
}

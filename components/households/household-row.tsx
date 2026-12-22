"use client";

import { useActionState, useEffect, useState } from "react";
import type { ActionState } from "@/lib/server/action-result";
import { Pencil, Trash2 } from "lucide-react";
import {
  deleteHouseholdAction,
  updateHouseholdAction,
} from "@/app/actions/kk";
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
  const clearSuccess = useWriteClearSuccess();
  return (
    <form
      action={state.updateAction}
      onSubmit={() => clearSuccess()}
      className="space-y-3 py-2"
    >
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
      <label className="flex min-h-11 items-center gap-2 text-[13px]">
        <input type="checkbox" name="active" defaultChecked={household.active} />
        Aktif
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

function HouseholdActions({
  household,
  canWrite,
  state,
}: {
  household: Household;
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
        aria-label={`Edit KK ${household.houseNo}`}
        className="min-h-11 min-w-11"
      >
        <Pencil />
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
            return;
          }
          clearSuccess();
        }}
      >
        <input type="hidden" name="id" value={household.id} />
        <Button
          type="submit"
          variant="ghost"
          disabled={state.deleting}
          aria-label={`Hapus KK ${household.houseNo}`}
          className="min-h-11 min-w-11 text-muted-foreground hover:text-rose"
        >
          <Trash2 />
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

function StatusBadge({ active }: { active: boolean }) {
  return (
    <Badge variant={active ? "success" : "secondary"}>
      {active ? "Aktif" : "Nonaktif"}
    </Badge>
  );
}

/** Desktop table row. */
export function HouseholdRow(props: Props) {
  const resetSignal = useWriteResetSignal();
  return <HouseholdRowInner key={resetSignal} {...props} />;
}

function HouseholdRowInner({ household, today, canWrite }: Props) {
  const state = useHouseholdRowState();

  return (
    <>
      <TableRow>
        <TableCell className="font-semibold text-ink tabular-nums">
          {household.houseNo}
        </TableCell>
        <TableCell className="font-medium text-ink">
          {household.headName}
        </TableCell>
        <TableCell>
          <StatusBadge active={household.active} />
        </TableCell>
        <TableCell className="text-muted-foreground tabular-nums">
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
export function HouseholdCard(props: Props) {
  const resetSignal = useWriteResetSignal();
  return <HouseholdCardInner key={resetSignal} {...props} />;
}

function HouseholdCardInner({ household, today, canWrite }: Props) {
  const state = useHouseholdRowState();

  return (
    <li className="space-y-3 rounded-xl border border-line/80 bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[12.5px] font-semibold text-ink tabular-nums">
            {household.houseNo}
          </p>
          <p className="text-[11.5px] font-medium text-ink-soft">
            {household.headName}
          </p>
          <p className="mt-1 text-[10.5px] text-muted-foreground tabular-nums">
            Mulai {household.joinedOn ? formatDateID(household.joinedOn) : "—"}
          </p>
        </div>
        <StatusBadge active={household.active} />
      </div>

      <HouseholdActions
        household={household}
        canWrite={canWrite}
        state={state}
      />

      {state.editing ? (
        <div className="rounded-xl border border-line bg-muted/40 p-3">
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

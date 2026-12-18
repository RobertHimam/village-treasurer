"use client";

import { useActionState } from "react";
import { createHouseholdAction } from "@/app/actions/kk";
import { FieldError, FormMessage } from "@/components/form-message";
import { useWriteSuccess } from "@/components/shell/write-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IDLE_STATE } from "@/lib/server/action-result";

export function HouseholdForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState(
    createHouseholdAction,
    IDLE_STATE,
  );
  useWriteSuccess(state);

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="house-no">Nomor rumah / blok</Label>
          <Input
            id="house-no"
            name="houseNo"
            placeholder="Contoh: Blok A No. 1"
            maxLength={30}
            required
            aria-invalid={Boolean(state.fieldErrors?.houseNo)}
          />
          <FieldError message={state.fieldErrors?.houseNo} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="head-name">Nama kepala keluarga</Label>
          <Input
            id="head-name"
            name="headName"
            maxLength={100}
            required
            aria-invalid={Boolean(state.fieldErrors?.headName)}
          />
          <FieldError message={state.fieldErrors?.headName} />
        </div>
      </div>
      <div className="space-y-2 sm:max-w-xs">
        <Label htmlFor="joined-on">Tanggal mulai (opsional)</Label>
        <Input
          id="joined-on"
          name="joinedOn"
          type="date"
          max={today}
          aria-invalid={Boolean(state.fieldErrors?.joinedOn)}
        />
        <FieldError message={state.fieldErrors?.joinedOn} />
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Menyimpan…" : "Tambah KK"}
      </Button>
    </form>
  );
}

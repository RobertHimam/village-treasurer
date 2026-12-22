"use client";

import { useActionState } from "react";
import { CalendarDays } from "lucide-react";
import { createHouseholdAction } from "@/app/actions/kk";
import { FieldError, FormMessage } from "@/components/form-message";
import { useWriteSuccess } from "@/components/shell/write-panel";
import { useEditedActionFields } from "@/hooks/use-edited-action-fields";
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
  const { markEdited, fieldErrors, showMessage } =
    useEditedActionFields(state);

  return (
    <form action={action} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="house-no">Nomor rumah / blok</Label>
        <Input
          id="house-no"
          name="houseNo"
          placeholder="Contoh: Blok A No. 1"
          maxLength={30}
          required
          onChange={() => markEdited("houseNo")}
          aria-invalid={Boolean(fieldErrors?.houseNo)}
        />
        <FieldError message={fieldErrors?.houseNo} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="head-name">Nama kepala keluarga</Label>
        <Input
          id="head-name"
          name="headName"
          maxLength={100}
          required
          onChange={() => markEdited("headName")}
          aria-invalid={Boolean(fieldErrors?.headName)}
        />
        <FieldError message={fieldErrors?.headName} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="joined-on">Tanggal mulai (opsional)</Label>
        <div className="relative">
          <CalendarDays
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id="joined-on"
            name="joinedOn"
            type="date"
            max={today}
            className="pl-9"
            onChange={() => markEdited("joinedOn")}
            aria-invalid={Boolean(fieldErrors?.joinedOn)}
          />
        </div>
        <FieldError message={fieldErrors?.joinedOn} />
      </div>
      {showMessage ? <FormMessage state={state} /> : null}
      <div className="space-y-2">
        <Button type="submit" disabled={pending} className="min-h-11 w-full text-base">
          {pending ? "Menyimpan…" : "Tambah KK"}
        </Button>
        <p className="text-center text-[11px] text-muted-foreground">
          Data ditulis ke spreadsheet · kunci tulis aktif
        </p>
      </div>
    </form>
  );
}

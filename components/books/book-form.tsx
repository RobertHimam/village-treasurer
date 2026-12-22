"use client";

import { useActionState } from "react";
import { createBookAction } from "@/app/actions/books";
import { FieldError, FormMessage } from "@/components/form-message";
import { useWriteSuccess } from "@/components/shell/write-panel";
import { useEditedActionFields } from "@/hooks/use-edited-action-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IDLE_STATE } from "@/lib/server/action-result";

export function BookForm() {
  const [state, action, pending] = useActionState(createBookAction, IDLE_STATE);
  useWriteSuccess(state);
  const { markEdited, fieldErrors, showMessage } =
    useEditedActionFields(state);

  return (
    <form action={action} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="book-name">Nama buku</Label>
        <Input
          id="book-name"
          name="name"
          placeholder="Contoh: Kas Pendidikan"
          maxLength={80}
          required
          onChange={() => markEdited("name")}
          aria-invalid={Boolean(fieldErrors?.name)}
        />
        <FieldError message={fieldErrors?.name} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="book-tab">Nama tab (opsional)</Label>
        <Input
          id="book-tab"
          name="tab"
          placeholder="Otomatis dari nama, mis. KAS PENDIDIKAN"
          maxLength={60}
          onChange={() => markEdited("tab")}
          aria-invalid={Boolean(fieldErrors?.tab)}
        />
        <FieldError message={fieldErrors?.tab} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="book-description">Deskripsi (opsional)</Label>
        <Input
          id="book-description"
          name="description"
          maxLength={300}
          onChange={() => markEdited("description")}
          aria-invalid={Boolean(fieldErrors?.description)}
        />
        <FieldError message={fieldErrors?.description} />
      </div>
      {showMessage ? <FormMessage state={state} /> : null}
      <div className="space-y-2">
        <Button type="submit" disabled={pending} className="min-h-11 w-full text-base">
          {pending ? "Menyimpan…" : "Tambah buku"}
        </Button>
        <p className="text-center text-[11px] text-muted-foreground">
          Data ditulis ke spreadsheet · kunci tulis aktif
        </p>
      </div>
    </form>
  );
}

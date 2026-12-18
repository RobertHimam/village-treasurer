"use client";

import { useActionState } from "react";
import { createBookAction } from "@/app/actions/books";
import { FieldError, FormMessage } from "@/components/form-message";
import { useWriteSuccess } from "@/components/shell/write-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IDLE_STATE } from "@/lib/server/action-result";

export function BookForm() {
  const [state, action, pending] = useActionState(createBookAction, IDLE_STATE);
  useWriteSuccess(state);

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="book-name">Nama buku</Label>
          <Input
            id="book-name"
            name="name"
            placeholder="Contoh: Kas Pendidikan"
            maxLength={80}
            required
            aria-invalid={Boolean(state.fieldErrors?.name)}
          />
          <FieldError message={state.fieldErrors?.name} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="book-tab">Nama tab (opsional)</Label>
          <Input
            id="book-tab"
            name="tab"
            placeholder="Otomatis dari nama, mis. KAS PENDIDIKAN"
            maxLength={60}
            aria-invalid={Boolean(state.fieldErrors?.tab)}
          />
          <FieldError message={state.fieldErrors?.tab} />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="book-description">Deskripsi (opsional)</Label>
        <Input
          id="book-description"
          name="description"
          maxLength={300}
          aria-invalid={Boolean(state.fieldErrors?.description)}
        />
        <FieldError message={state.fieldErrors?.description} />
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Menyimpan…" : "Tambah buku"}
      </Button>
    </form>
  );
}

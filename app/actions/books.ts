"use server";

import { revalidatePath } from "next/cache";
import { requireBendahara } from "@/lib/server/auth";
import {
  failure,
  readBoolean,
  readString,
  success,
  type ActionState,
} from "@/lib/server/action-result";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import {
  createBook,
  deleteBook,
  updateBook,
} from "@/lib/sheets/service";

function revalidateAll() {
  revalidatePath("/buku");
  revalidatePath("/transaksi");
  revalidatePath("/transfer");
}

export async function createBookAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await requireBendahara();
    const book = await createBook(
      getSheetServiceDeps(),
      { email: user.email, role: user.role },
      {
        name: readString(formData, "name"),
        tab: readString(formData, "tab"),
        description: readString(formData, "description"),
        active: true,
      },
    );
    revalidateAll();
    return success(`Buku "${book.name}" dibuat dengan tab ${book.tab}.`);
  } catch (error) {
    return failure(error);
  }
}

export async function updateBookAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await requireBendahara();
    const id = readString(formData, "id");
    const book = await updateBook(
      getSheetServiceDeps(),
      { email: user.email, role: user.role },
      id,
      {
        name: readString(formData, "name"),
        tab: readString(formData, "tab"),
        description: readString(formData, "description"),
        active: readBoolean(formData, "active"),
      },
    );
    revalidateAll();
    return success(`Buku "${book.name}" diperbarui.`);
  } catch (error) {
    return failure(error);
  }
}

export async function deleteBookAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await requireBendahara();
    await deleteBook(
      getSheetServiceDeps(),
      { email: user.email, role: user.role },
      readString(formData, "id"),
    );
    revalidateAll();
    return success("Buku dihapus.");
  } catch (error) {
    return failure(error);
  }
}

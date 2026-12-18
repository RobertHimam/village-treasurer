"use server";

import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/domain/id";
import { formatRupiah, parseRupiah } from "@/lib/domain/money";
import type { TransactionType } from "@/lib/domain/types";
import {
  failure,
  readString,
  success,
  type ActionState,
} from "@/lib/server/action-result";
import { requireBendahara } from "@/lib/server/auth";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
} from "@/lib/sheets/service";

const INVALID_ID_MESSAGE =
  "ID transaksi tidak valid. Muat ulang halaman lalu coba lagi.";

function readDraft(formData: FormData) {
  // Pass the raw value through: validation rejects anything that is not
  // "in"/"out" instead of silently recording the money in the wrong direction.
  const type = readString(formData, "type") as TransactionType;
  return {
    id: readString(formData, "id"),
    bookId: readString(formData, "bookId"),
    type: type as TransactionType,
    date: readString(formData, "date"),
    description: readString(formData, "description"),
    amount: parseRupiah(readString(formData, "amount")) ?? 0,
  };
}

function revalidateTransactions() {
  revalidatePath("/transaksi");
  revalidatePath("/transfer");
}

export async function createTransactionAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await requireBendahara();
    const draft = readDraft(formData);
    if (!isUuid(draft.id)) {
      return { status: "error", message: INVALID_ID_MESSAGE, code: "V-002" };
    }
    const result = await createTransaction(
      getSheetServiceDeps(),
      { email: user.email, role: user.role },
      draft,
    );
    revalidateTransactions();
    return success(
      `Transaksi tersimpan. Saldo buku sekarang ${formatRupiah(result.balance)}.`,
    );
  } catch (error) {
    return failure(error);
  }
}

export async function updateTransactionAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await requireBendahara();
    const draft = readDraft(formData);
    if (draft.id && !isUuid(draft.id)) {
      return { status: "error", message: INVALID_ID_MESSAGE, code: "V-002" };
    }
    const result = await updateTransaction(
      getSheetServiceDeps(),
      { email: user.email, role: user.role },
      draft,
    );
    revalidateTransactions();
    return success(
      `Perubahan tersimpan. Saldo buku sekarang ${formatRupiah(result.balance)}.`,
    );
  } catch (error) {
    return failure(error);
  }
}

export async function deleteTransactionAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await requireBendahara();
    const id = readString(formData, "id");
    if (id && !isUuid(id)) {
      return { status: "error", message: INVALID_ID_MESSAGE, code: "V-002" };
    }
    const result = await deleteTransaction(
      getSheetServiceDeps(),
      { email: user.email, role: user.role },
      {
        id,
        bookId: readString(formData, "bookId"),
      },
    );
    revalidateTransactions();
    return success(
      result.deleted.length > 1
        ? "Transfer dihapus beserta pasangannya."
        : "Transaksi terakhir dihapus.",
    );
  } catch (error) {
    return failure(error);
  }
}

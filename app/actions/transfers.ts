"use server";

import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/domain/id";
import { formatRupiah, parseRupiah } from "@/lib/domain/money";
import {
  failure,
  readBoolean,
  readString,
  success,
  type ActionState,
} from "@/lib/server/action-result";
import { requireBendahara } from "@/lib/server/auth";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import { createTransfer } from "@/lib/sheets/service";

export async function createTransferAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await requireBendahara();
    const outId = readString(formData, "outId");
    const inId = readString(formData, "inId");
    if (!isUuid(outId) || !isUuid(inId)) {
      return {
        status: "error",
        message:
          "ID transfer tidak valid. Muat ulang halaman lalu coba lagi.",
        code: "V-002",
      };
    }
    const result = await createTransfer(
      getSheetServiceDeps(),
      { email: user.email, role: user.role },
      {
        outId,
        inId,
        sourceBookId: readString(formData, "sourceBookId"),
        destinationBookId: readString(formData, "destinationBookId"),
        date: readString(formData, "date"),
        description: readString(formData, "description"),
        amount: parseRupiah(readString(formData, "amount")) ?? 0,
      },
      { force: readBoolean(formData, "force") },
    );

    if ("needsConfirmation" in result) {
      return {
        status: "warning",
        message: result.warning,
        warning: result.warning,
      };
    }

    revalidatePath("/transaksi");
    revalidatePath("/transfer");
    return success(
      `Transfer tersimpan. Saldo sumber ${formatRupiah(
        result.sourceBalance,
      )}, saldo tujuan ${formatRupiah(result.destinationBalance)}.`,
    );
  } catch (error) {
    return failure(error);
  }
}

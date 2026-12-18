"use server";

import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/domain/id";
import { formatRupiah, parseRupiah } from "@/lib/domain/money";
import {
  failure,
  readString,
  success,
  type ActionState,
} from "@/lib/server/action-result";
import { requireBendahara } from "@/lib/server/auth";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import {
  cancelDuesPayment,
  createDuesPayment,
  createRate,
  resumeDuesPayment,
} from "@/lib/sheets/service";

function revalidateDues() {
  revalidatePath("/tarif");
  revalidatePath("/iuran");
  revalidatePath("/tunggakan");
}

function readInteger(formData: FormData, key: string): number {
  const raw = readString(formData, key);
  if (!/^-?\d+$/.test(raw)) return Number.NaN;
  return Number(raw);
}

/** Tick values are "2026-01"; anything else is ignored here and rejected by validation. */
function readPeriods(formData: FormData): Array<{ year: number; month: number }> {
  return formData
    .getAll("periods")
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter((value) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value))
    .map((value) => ({
      year: Number(value.slice(0, 4)),
      month: Number(value.slice(5, 7)),
    }));
}

export async function createRateAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await requireBendahara();
    const rate = await createRate(
      getSheetServiceDeps(),
      { email: user.email, role: user.role },
      {
        year: readInteger(formData, "year"),
        effectiveFrom: readString(formData, "effectiveFrom"),
        total: parseRupiah(readString(formData, "total")) ?? 0,
        kasRt: parseRupiah(readString(formData, "kasRt")) ?? 0,
        dansos: parseRupiah(readString(formData, "dansos")) ?? 0,
        seventeen: parseRupiah(readString(formData, "seventeen")) ?? 0,
      },
    );
    revalidateDues();
    return success(
      `Tarif ${rate.year} sejak ${rate.effectiveFrom} tersimpan. Tarif lama tetap berlaku untuk periode sebelumnya.`,
    );
  } catch (error) {
    return failure(error);
  }
}

export async function createDuesPaymentAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await requireBendahara();
    const id = readString(formData, "id");
    if (!isUuid(id)) {
      return {
        status: "error",
        message:
          "ID pembayaran tidak valid. Muat ulang halaman lalu coba lagi.",
        code: "V-002",
      };
    }
    const result = await createDuesPayment(
      getSheetServiceDeps(),
      { email: user.email, role: user.role },
      {
        id,
        householdId: readString(formData, "householdId"),
        date: readString(formData, "date"),
        periods: readPeriods(formData),
        amount: parseRupiah(readString(formData, "amount")) ?? 0,
      },
    );
    revalidateDues();
    return success(
      `Kuitansi ${result.receiptNo} tersimpan: ${result.periods.length} periode, total ${formatRupiah(result.amount)}.`,
    );
  } catch (error) {
    return failure(error);
  }
}

/** Continue a payment whose earlier write stopped halfway (P1-2). */
export async function resumeDuesPaymentAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await requireBendahara();
    const id = readString(formData, "id");
    if (!isUuid(id)) {
      return {
        status: "error",
        message:
          "ID pembayaran tidak valid. Muat ulang halaman lalu coba lagi.",
        code: "V-002",
      };
    }
    const result = await resumeDuesPayment(
      getSheetServiceDeps(),
      { email: user.email, role: user.role },
      id,
    );
    revalidateDues();
    return success(
      `Kuitansi ${result.receiptNo} selesai: ${result.periods.length} periode, total ${formatRupiah(result.amount)}.`,
    );
  } catch (error) {
    return failure(error);
  }
}

/** Roll a half-written payment back before any further write (P1-2). */
export async function cancelDuesPaymentAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await requireBendahara();
    const id = readString(formData, "id");
    if (!isUuid(id)) {
      return {
        status: "error",
        message:
          "ID pembayaran tidak valid. Muat ulang halaman lalu coba lagi.",
        code: "V-002",
      };
    }
    const result = await cancelDuesPayment(
      getSheetServiceDeps(),
      { email: user.email, role: user.role },
      id,
    );
    revalidateDues();
    return success(
      `Pembayaran ${result.receiptNo} dibatalkan. ${result.deleted.length} baris yang sempat tertulis sudah dihapus; periode itu bisa dibayar lagi.`,
    );
  } catch (error) {
    return failure(error);
  }
}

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
  createHousehold,
  deleteHousehold,
  updateHousehold,
} from "@/lib/sheets/service";

function revalidateKk() {
  revalidatePath("/kk");
}

export async function createHouseholdAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await requireBendahara();
    const household = await createHousehold(
      getSheetServiceDeps(),
      { email: user.email, role: user.role },
      {
        houseNo: readString(formData, "houseNo"),
        headName: readString(formData, "headName"),
        joinedOn: readString(formData, "joinedOn"),
        active: true,
      },
    );
    revalidateKk();
    return success(`KK ${household.houseNo} ditambahkan.`);
  } catch (error) {
    return failure(error);
  }
}

export async function updateHouseholdAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await requireBendahara();
    const household = await updateHousehold(
      getSheetServiceDeps(),
      { email: user.email, role: user.role },
      readString(formData, "id"),
      {
        houseNo: readString(formData, "houseNo"),
        headName: readString(formData, "headName"),
        joinedOn: readString(formData, "joinedOn"),
        active: readBoolean(formData, "active"),
      },
    );
    revalidateKk();
    return success(`KK ${household.houseNo} diperbarui.`);
  } catch (error) {
    return failure(error);
  }
}

export async function deleteHouseholdAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await requireBendahara();
    await deleteHousehold(
      getSheetServiceDeps(),
      { email: user.email, role: user.role },
      readString(formData, "id"),
    );
    revalidateKk();
    return success("KK dihapus.");
  } catch (error) {
    return failure(error);
  }
}

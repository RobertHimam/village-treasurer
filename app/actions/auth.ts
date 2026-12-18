"use server";

import { headers, cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  formatRetryAfter,
  getLoginLimiter,
} from "@/lib/server/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isDemoMode } from "@/lib/server/demo";
import {
  DEMO_ROLE_COOKIE,
  normalizeDemoRole,
} from "@/lib/demo/session";
import type { ActionState } from "@/lib/server/action-result";

export async function loginAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  // Demo mode is always signed in; no Supabase call and no password.
  if (isDemoMode()) redirect("/transaksi");

  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { status: "error", message: "Email dan kata sandi wajib diisi." };
  }

  const headerList = await headers();
  const ip =
    headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headerList.get("x-real-ip") ||
    "lokal";

  const limit = getLoginLimiter().check([
    `ip:${ip}`,
    `email:${email.toLowerCase()}`,
  ]);
  if (limit.blocked) {
    return {
      status: "error",
      message: `Terlalu banyak percobaan masuk. Coba lagi dalam ${formatRetryAfter(
        limit.retryAfterMs,
      )}.`,
      code: "A-429",
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      status: "error",
      message:
        "Layanan masuk belum siap. Hubungi admin untuk menyelesaikan pengaturan.",
      code: "A-500",
    };
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { status: "error", message: "Email atau kata sandi salah." };
  }

  redirect("/transaksi");
}

export async function logoutAction(): Promise<void> {
  if (isDemoMode()) {
    const store = await cookies();
    store.delete(DEMO_ROLE_COOKIE);
    redirect("/transaksi");
  }

  const supabase = await createSupabaseServerClient();
  await supabase?.auth.signOut();
  redirect("/login");
}

/**
 * Demo-only role switch used by the banner. It never runs outside demo mode.
 */
export async function setDemoRoleAction(formData: FormData): Promise<void> {
  if (!isDemoMode()) redirect("/transaksi");

  const store = await cookies();
  store.set(DEMO_ROLE_COOKIE, normalizeDemoRole(formData.get("role")), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: false,
    maxAge: 60 * 60 * 8,
  });
  redirect("/transaksi");
}

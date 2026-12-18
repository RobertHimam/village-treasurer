/**
 * Demo session. Server-only.
 *
 * No Supabase client is created in demo mode: the signed-in user is chosen from
 * a cookie so the same UI can be checked as Bendahara (write) and Ketua RT
 * (read only). The cookie is honoured only while `isDemoMode()` is true.
 */
import "server-only";
import { cookies } from "next/headers";
import type { Role } from "@/lib/domain/types";
import type { SessionUser } from "@/lib/supabase/server";

export const DEMO_ROLE_COOKIE = "kasrt_demo_role";

const DEMO_USERS: Record<Role, SessionUser> = {
  bendahara: {
    id: "d0000000-0000-4000-8000-000000000001",
    email: "bendahara@demo.local",
    role: "bendahara",
  },
  ketua_rt: {
    id: "d0000000-0000-4000-8000-000000000002",
    email: "ketua.rt@demo.local",
    role: "ketua_rt",
  },
};

export function demoUserForRole(role: Role): SessionUser {
  return DEMO_USERS[role];
}

export function normalizeDemoRole(value: unknown): Role {
  return value === "ketua_rt" ? "ketua_rt" : "bendahara";
}

/** Current demo user; defaults to Bendahara when no role cookie is set. */
export async function getDemoUser(): Promise<SessionUser> {
  const store = await cookies();
  return demoUserForRole(
    normalizeDemoRole(store.get(DEMO_ROLE_COOKIE)?.value),
  );
}

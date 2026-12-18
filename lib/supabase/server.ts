import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Role } from "@/lib/domain/types";
import { getSupabaseConfig } from "@/lib/server/env";
import { isDemoMode } from "@/lib/server/demo";
import { getDemoUser } from "@/lib/demo/session";
import { hardenCookieOptions } from "./cookies";

export interface SessionUser {
  id: string;
  email: string;
  role: Role;
}

export type SessionResult =
  | { status: "anonymous" }
  | { status: "no_profile"; email: string }
  | { status: "ok"; user: SessionUser };

export { SESSION_COOKIE_MAX_AGE, hardenCookieOptions } from "./cookies";

/**
 * Supabase client for Server Components and Server Actions. Returns null when
 * Supabase is not configured, so pages can show a setup notice.
 */
export async function createSupabaseServerClient() {
  const config = getSupabaseConfig();
  if (!config) return null;
  const cookieStore = await cookies();
  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, hardenCookieOptions(options)),
          );
        } catch {
          // Called from a Server Component; the proxy refreshes the session.
        }
      },
    },
  });
}

function normalizeRole(value: unknown): Role | null {
  if (value === "bendahara") return "bendahara";
  if (value === "ketua_rt") return "ketua_rt";
  return null;
}

/**
 * Current user with their role, read only from `profiles`.
 *
 * Fail closed (K1): a signed-in account with no profile row, or with a role
 * that is not one of the two known values, is NOT treated as read-only — it is
 * treated as having no access at all.
 */
export async function getSession(): Promise<SessionResult> {
  // Demo mode picks the user from a cookie and never calls Supabase.
  if (isDemoMode()) {
    return { status: "ok", user: await getDemoUser() };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { status: "anonymous" };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: "anonymous" };

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const role = error ? null : normalizeRole(profile?.role);
  if (!role) {
    return { status: "no_profile", email: user.email ?? "" };
  }

  return {
    status: "ok",
    user: { id: user.id, email: user.email ?? "", role },
  };
}

export function roleLabel(role: Role): string {
  return role === "bendahara" ? "Bendahara" : "Ketua RT";
}

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/server/env";
import { isDemoMode } from "@/lib/server/demo";
import { hardenCookieOptions } from "./cookies";

/**
 * Refresh the Supabase session and gate the app routes. Called by proxy.ts.
 * With Supabase not configured the app is left open so the setup notice can be
 * read; real deployments always set the Supabase variables.
 */
/** Public read-only page allowed without a Supabase session (ADR 0025). */
export function isPublicDuesPath(pathname: string): boolean {
  return pathname === "/iuran-warga" || pathname === "/iuran-warga/";
}

export async function updateSession(request: NextRequest) {
  // Demo mode is a closed local loop: never refresh or redirect through Supabase.
  if (isDemoMode()) return NextResponse.next({ request });

  const { pathname } = request.nextUrl;
  // The public dues page needs no session; skip Supabase entirely so it stays
  // reachable anonymously even when Supabase is configured (ADR 0025).
  if (isPublicDuesPath(pathname)) return NextResponse.next({ request });

  const config = getSupabaseConfig();
  if (!config) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, hardenCookieOptions(options)),
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isLogin = pathname === "/login";

  if (!user && !isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (user && isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/transaksi";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

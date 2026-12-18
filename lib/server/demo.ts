/**
 * Local demo switch. Server-only.
 *
 * The demo replaces Google Sheets and Supabase with an in-memory store so the
 * whole UI can be tried without credentials. It must never be reachable in a
 * real deployment: `LOCAL_DEMO=true` is a hard error when NODE_ENV is
 * `production`, and an empty credential set alone never turns it on.
 */

const DEMO_FLAG = "LOCAL_DEMO";

export const DEMO_PRODUCTION_MESSAGE =
  "LOCAL_DEMO=true tidak diizinkan saat NODE_ENV=production. Hapus variabel itu dari environment sebelum menjalankan aplikasi produksi.";

export function isDemoRequested(): boolean {
  return (process.env[DEMO_FLAG] ?? "").trim().toLowerCase() === "true";
}

/**
 * True only when the explicit flag is set outside production. Throws instead of
 * quietly ignoring the flag in production, so a misconfigured deployment fails
 * loudly at the first request (and at startup through instrumentation.ts).
 */
export function isDemoMode(): boolean {
  if (!isDemoRequested()) return false;
  if (process.env.NODE_ENV === "production") {
    throw new Error(DEMO_PRODUCTION_MESSAGE);
  }
  return true;
}

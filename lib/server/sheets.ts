/**
 * Request-scoped wiring for the Sheets layer. Server-only.
 */
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { createSheetsApi } from "@/lib/sheets/api";
import { createTokenProvider } from "@/lib/sheets/auth";
import { getSharedCache } from "@/lib/sheets/cache";
import {
  createMemoryLock,
  createSupabaseLock,
  lockTtlSeconds,
} from "@/lib/sheets/lock";
import {
  createAuditRepository,
  createBookRepository,
  createDuesRepository,
  createHouseholdRepository,
  createLedgerRepository,
  createLegacyRecapRepository,
  createRateRepository,
  createSettingsRepository,
} from "@/lib/sheets/repositories";
import type { SheetServiceDeps } from "@/lib/sheets/service";
import { getDemoDeps } from "@/lib/demo/sheets";
import { getSupabaseConfig, requireGoogleConfig } from "./env";
import { isDemoMode } from "./demo";
import { ConfigurationError } from "./errors";

function resolveLock() {
  const supabase = getSupabaseConfig();
  if (supabase?.serviceRoleKey) {
    return createSupabaseLock(
      createClient(supabase.url, supabase.serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
      { ttlSeconds: lockTtlSeconds() },
    );
  }

  // Fail closed (T2): an in-memory lock silently disables multi-instance
  // protection, so it is allowed only when explicitly requested for local
  // development or tests.
  const allowMemory = process.env.ALLOW_IN_MEMORY_LOCK === "true";
  if (process.env.NODE_ENV === "production" || !allowMemory) {
    throw new ConfigurationError(
      "Kunci tulis belum dikonfigurasi. Hubungi admin: SUPABASE_SERVICE_ROLE_KEY wajib diisi. (K-500)",
    );
  }
  console.warn(
    "ALLOW_IN_MEMORY_LOCK=true: memakai kunci tulis in-memory. Jangan dipakai di produksi.",
  );
  return createMemoryLock();
}

export function getSheetServiceDeps(): SheetServiceDeps {
  // Demo mode never reads Google credentials or touches Supabase.
  if (isDemoMode()) return getDemoDeps();

  const config = requireGoogleConfig();
  const tokens = createTokenProvider({
    clientEmail: config.serviceAccountEmail,
    privateKey: config.privateKey,
  });
  const api = createSheetsApi({
    spreadsheetId: config.spreadsheetId,
    tokens,
  });
  const cache = getSharedCache();

  return {
    api,
    cache,
    lock: resolveLock(),
    ledgers: createLedgerRepository(api, cache),
    books: createBookRepository(api, cache),
    households: createHouseholdRepository(api, cache),
    rates: createRateRepository(api, cache),
    dues: createDuesRepository(api, cache),
    audit: createAuditRepository(api, cache),
    settings: createSettingsRepository(api, cache),
    legacyRecaps: createLegacyRecapRepository(api, cache),
  };
}

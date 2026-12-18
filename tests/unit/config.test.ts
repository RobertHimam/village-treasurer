import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConfigurationError } from "@/lib/server/errors";
import { getSheetServiceDeps } from "@/lib/server/sheets";

const ENV_KEYS = [
  "GOOGLE_SERVICE_ACCOUNT_EMAIL",
  "GOOGLE_PRIVATE_KEY",
  "GOOGLE_SPREADSHEET_ID",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "ALLOW_IN_MEMORY_LOCK",
] as const;

const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of ENV_KEYS) saved[key] = process.env[key];
  process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "test@example.com";
  process.env.GOOGLE_PRIVATE_KEY = "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----";
  process.env.GOOGLE_SPREADSHEET_ID = "test-sheet";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.ALLOW_IN_MEMORY_LOCK;
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe("write-lock configuration fails closed (T2)", () => {
  it("refuses to start without SUPABASE_SERVICE_ROLE_KEY", () => {
    expect(() => getSheetServiceDeps()).toThrow(ConfigurationError);
    expect(() => getSheetServiceDeps()).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it("allows the in-memory lock only with an explicit flag", () => {
    process.env.ALLOW_IN_MEMORY_LOCK = "true";
    const deps = getSheetServiceDeps();
    expect(deps.lock).toBeDefined();
    expect(deps.ledgers).toBeDefined();
  });

  it("uses the Supabase lock when the service role key is present", () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role";
    const deps = getSheetServiceDeps();
    expect(deps.lock).toBeDefined();
  });
});

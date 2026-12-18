import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(async () => ({ data: { user: null } })),
  createServerClient: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (...args: unknown[]) => {
    mocks.createServerClient(...args);
    return { auth: { getUser: mocks.getUser } };
  },
}));

import { isPublicDuesPath, updateSession } from "@/lib/supabase/proxy";

const ENV_KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "LOCAL_DEMO",
] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of ENV_KEYS) saved[key] = process.env[key];
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
  delete process.env.LOCAL_DEMO;
  mocks.getUser.mockClear();
  mocks.getUser.mockResolvedValue({ data: { user: null } });
  mocks.createServerClient.mockClear();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe("public dues route guard (ADR 0025)", () => {
  it("recognises only the exact public dues path", () => {
    expect(isPublicDuesPath("/iuran-warga")).toBe(true);
    expect(isPublicDuesPath("/iuran-warga/")).toBe(true);
    expect(isPublicDuesPath("/iuran-wargax")).toBe(false);
    expect(isPublicDuesPath("/iuran-warga/lain")).toBe(false);
    expect(isPublicDuesPath("/transaksi")).toBe(false);
  });

  it("lets an anonymous visitor open /iuran-warga when Supabase is configured", async () => {
    const response = await updateSession(
      new NextRequest("http://localhost/iuran-warga"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    // The public route must not depend on a Supabase session lookup.
    expect(mocks.createServerClient).not.toHaveBeenCalled();
  });

  it("lets the public page through with a query string and a trailing slash", async () => {
    for (const url of [
      "http://localhost/iuran-warga?tahun=2026",
      "http://localhost/iuran-warga/?tahun=2026",
    ]) {
      mocks.createServerClient.mockClear();
      const response = await updateSession(new NextRequest(url));
      expect(response.status, url).toBe(200);
      expect(response.headers.get("location"), url).toBeNull();
      expect(mocks.createServerClient, url).not.toHaveBeenCalled();
    }
  });

  it("keeps redirecting anonymous visitors from other routes to /login", async () => {
    const response = await updateSession(
      new NextRequest("http://localhost/transaksi"),
    );
    expect(response.status).toBeGreaterThanOrEqual(300);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/login");
    expect(location).toContain("next=%2Ftransaksi");
    expect(mocks.createServerClient).toHaveBeenCalledTimes(1);
  });

  it("does not accidentally exempt a similar-looking route", async () => {
    const response = await updateSession(
      new NextRequest("http://localhost/iuran-wargax"),
    );
    expect(response.status).toBeGreaterThanOrEqual(300);
    expect(response.headers.get("location")).toContain("/login");
  });

  it("does not exempt a path traversal into an internal route", async () => {
    const response = await updateSession(
      new NextRequest("http://localhost/iuran-warga/../transaksi"),
    );
    expect(response.status).toBeGreaterThanOrEqual(300);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/login");
    expect(location).toContain("next=%2Ftransaksi");
    expect(mocks.createServerClient).toHaveBeenCalledTimes(1);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(async () => ({ data: { user: null as unknown } })),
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

describe("reports route guard (ADR 0030)", () => {
  it("does not treat /laporan or /laporan/pdf as public", () => {
    expect(isPublicDuesPath("/laporan")).toBe(false);
    expect(isPublicDuesPath("/laporan/pdf")).toBe(false);
    for (const path of [
      "/laporan/",
      "/LAPORAN",
      "/Laporan/Pdf",
      "/%6Caporan",
      "/%6Caporan/pdf",
      "/laporan%2Fpdf",
      "//laporan",
      "/laporan//pdf",
    ]) {
      expect(isPublicDuesPath(path), path).toBe(false);
    }
  });

  it("redirects anonymous visitors from /laporan to /login", async () => {
    const response = await updateSession(new NextRequest("http://localhost/laporan"));
    expect(response.status).toBeGreaterThanOrEqual(300);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/login");
    expect(location).toContain("next=%2Flaporan");
    expect(mocks.createServerClient).toHaveBeenCalledTimes(1);
  });

  it("redirects anonymous visitors from /laporan/pdf to /login", async () => {
    const response = await updateSession(
      new NextRequest("http://localhost/laporan/pdf?laporan=buku-kas&tahun=2026"),
    );
    expect(response.status).toBeGreaterThanOrEqual(300);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/login");
    expect(location).toContain("next=%2Flaporan%2Fpdf");
  });

  it("redirects anonymous visitors from path variants of /laporan and /laporan/pdf", async () => {
    const variants = [
      "http://localhost/laporan/",
      "http://localhost/LAPORAN",
      "http://localhost/Laporan/Pdf",
      "http://localhost/%6Caporan",
      "http://localhost/%6Caporan/pdf",
      "http://localhost/laporan%2Fpdf",
      "http://localhost//laporan",
      "http://localhost/laporan//pdf",
      "http://localhost/laporan/pdf/",
    ];
    for (const url of variants) {
      mocks.createServerClient.mockClear();
      const response = await updateSession(new NextRequest(url));
      expect(response.status, url).toBeGreaterThanOrEqual(300);
      const location = response.headers.get("location") ?? "";
      expect(location, url).toContain("/login");
      expect(location, url).toContain("next=");
      expect(mocks.createServerClient, url).toHaveBeenCalledTimes(1);
    }
  });

  it("refuses LOCAL_DEMO in production instead of opening the report route", async () => {
    const env = process.env as Record<string, string | undefined>;
    const previousNodeEnv = env.NODE_ENV;
    process.env.LOCAL_DEMO = "true";
    env.NODE_ENV = "production";
    try {
      await expect(
        updateSession(new NextRequest("http://localhost/laporan")),
      ).rejects.toThrow(/produksi/);
      await expect(
        updateSession(new NextRequest("http://localhost/laporan/pdf")),
      ).rejects.toThrow(/produksi/);
    } finally {
      env.NODE_ENV = previousNodeEnv;
    }
  });

  it("lets a signed-in user through to /laporan and /laporan/pdf", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
    });
    for (const url of [
      "http://localhost/laporan?laporan=rekap-iuran&tahun=2026",
      "http://localhost/laporan/pdf?laporan=tunggakan&tahun=2026",
    ]) {
      const response = await updateSession(new NextRequest(url));
      expect(response.status, url).toBe(200);
      expect(response.headers.get("location"), url).toBeNull();
    }
  });
});

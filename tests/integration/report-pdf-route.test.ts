import { NextRequest } from "next/server";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SheetServiceDeps } from "@/lib/sheets/service";
import { FakeSpreadsheet } from "../helpers/fake-sheets";
import {
  createHarness,
  seedSpreadsheet,
  server,
  testId,
} from "../helpers/sheets-fixture";

type MockSession =
  | { status: "anonymous" }
  | { status: "no_profile"; email: string }
  | {
      status: "ok";
      user: { id: string; email: string; role: "bendahara" | "ketua_rt" };
    };

const state = vi.hoisted(() => ({
  session: {
    status: "ok",
    user: {
      id: "u1",
      email: "bendahara@example.com",
      role: "bendahara",
    },
  } as MockSession,
  deps: null as unknown as SheetServiceDeps,
  googleConfigured: true,
}));

vi.mock("@/lib/supabase/server", () => ({
  getSession: async () => state.session,
}));

vi.mock("@/lib/server/env", () => ({
  isGoogleConfigured: () => state.googleConfigured,
}));

vi.mock("@/lib/server/demo", () => ({
  isDemoMode: () => false,
}));

vi.mock("@/lib/server/sheets", () => ({
  getSheetServiceDeps: () => state.deps,
}));

import { GET } from "@/app/laporan/pdf/route";

const KK_01 = testId("kk-01");
const KK_03 = testId("kk-03");
const KK_07 = testId("kk-07");

function richFake(): FakeSpreadsheet {
  const fake = new FakeSpreadsheet(seedSpreadsheet());
  fake.sheets.get("KAS RT")!.rows.push([
    "15/02/2026",
    "Beli ATK",
    0,
    100000,
    12333800,
    "",
  ]);
  const kk = fake.sheets.get("KK")!;
  kk.rows.push(
    [KK_01, "01", "Budi Santoso", "TRUE", "2024-01-01"],
    [KK_03, "03", "Siti Aminah", "TRUE", "2024-01-01"],
    [KK_07, "07", "Agus Wijaya", "TRUE", "2024-02-01"],
  );
  fake.sheets.get("TARIF")!.rows.push([
    testId("rate-2026"),
    2026,
    "2026-01-01",
    65000,
    57000,
    5000,
    3000,
  ]);
  fake.sheets.get("IURAN")!.rows.push(
    [
      testId("iuran-1"),
      "KT-202612-0001",
      KK_01,
      "05/12/2026",
      2026,
      12,
      65000,
      testId("rate-2026"),
      "bendahara@example.com",
    ],
    [
      testId("iuran-2"),
      "KT-202612-0002",
      KK_03,
      "06/12/2026",
      2026,
      12,
      65000,
      testId("rate-2026"),
      "bendahara@example.com",
    ],
  );
  fake.sheets.get("REKAP_LEGACY")!.rows.push([
    2026, 1, 2, 130000, 114000, 10000, 6000,
  ]);
  fake.sheets.get("PENGATURAN")!.rows[1] = [
    "mulai_catat_per_kk",
    "2026-12-01",
  ];
  return fake;
}

function request(query: string): NextRequest {
  return new NextRequest(`http://localhost/laporan/pdf?${query}`);
}

async function jsonOf(response: Response): Promise<{
  error: string;
  code: string;
}> {
  return (await response.json()) as { error: string; code: string };
}

beforeEach(() => {
  state.session = {
    status: "ok",
    user: {
      id: "u1",
      email: "bendahara@example.com",
      role: "bendahara",
    },
  };
  state.googleConfigured = true;
  const harness = createHarness(richFake());
  state.deps = harness.deps;
});

afterEach(() => {
  state.googleConfigured = true;
});

describe("GET /laporan/pdf authentication and roles (ADR 0028, 0030)", () => {
  it("rejects an anonymous caller with 401 JSON, never a PDF", async () => {
    state.session = { status: "anonymous" };
    const response = await GET(request("laporan=buku-kas&tahun=2026"));
    expect(response.status).toBe(401);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("content-disposition")).toBeNull();
    const body = await jsonOf(response);
    expect(body.code).toBe("unauthorized");
    expect(body.error).toContain("masuk");
  });

  it("rejects a signed-in account without a known role with 403", async () => {
    state.session = { status: "no_profile", email: "orang@example.com" };
    const response = await GET(request("laporan=tunggakan&tahun=2026"));
    expect(response.status).toBe(403);
    const body = await jsonOf(response);
    expect(body.code).toBe("forbidden");
  });

  it("lets Bendahara download a valid PDF with the right headers", async () => {
    const response = await GET(
      request("laporan=buku-kas&periode=tahunan&tahun=2026"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="laporan-buku-kas-tahunan-2026.pdf"',
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(Buffer.from(bytes.subarray(0, 5)).toString("latin1")).toBe("%PDF-");
    expect(bytes.byteLength).toBeGreaterThan(1000);
    expect(response.headers.get("content-length")).toBe(String(bytes.byteLength));
  });

  it("lets Ketua RT open and download reports too (read-only role allowed)", async () => {
    state.session = {
      status: "ok",
      user: {
        id: "u2",
        email: "ketuart31@example.com",
        role: "ketua_rt",
      },
    };
    const response = await GET(
      request("laporan=konsolidasi&periode=bulanan&tahun=2026&bulan=2"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="laporan-konsolidasi-bulanan-2026-02.pdf"',
    );
  });

  it("names Rekap and Tunggakan PDFs according to the pattern", async () => {
    const recap = await GET(
      request("laporan=rekap-iuran&periode=tahunan&tahun=2026"),
    );
    expect(recap.headers.get("content-disposition")).toBe(
      'attachment; filename="laporan-rekap-iuran-tahunan-2026.pdf"',
    );

    const arrears = await GET(
      request(
        "laporan=tunggakan&periode=rentang&dari=2025-07-01&sampai=2026-06-30",
      ),
    );
    expect(arrears.status).toBe(200);
    expect(arrears.headers.get("content-disposition")).toBe(
      'attachment; filename="laporan-tunggakan-2026.pdf"',
    );
  });

  it("falls back safely to the default period for invalid range parameters", async () => {
    const response = await GET(
      request(
        "laporan=ngawur&periode=rentang&dari=2026-09-30&sampai=2026-07-01",
      ),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="laporan-buku-kas-tahunan-2026.pdf"',
    );
  });
});

describe("GET /laporan/pdf failure policy (ADR 0036)", () => {
  it("refuses a broken balance chain with 409 JSON and no PDF", async () => {
    const fake = richFake();
    fake.sheets.get("KAS RT")!.rows[3][4] = 9999999;
    state.deps = createHarness(fake).deps;

    const response = await GET(request("laporan=buku-kas&tahun=2026"));
    expect(response.status).toBe(409);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("content-disposition")).toBeNull();
    const body = await jsonOf(response);
    expect(body.code).toBe("ledger_broken");
    expect(body.error).toContain("tidak berurutan");
    expect(body.error).toContain("Kas RT");
  });

  it("refuses a ledger blank row with 409 JSON and no PDF", async () => {
    const fake = richFake();
    fake.sheets.get("KAS RT")!.rows[1] = [];
    state.deps = createHarness(fake).deps;

    const response = await GET(request("laporan=buku-kas&tahun=2026"));
    expect(response.status).toBe(409);
    const body = await jsonOf(response);
    expect(body.code).toBe("ledger_blank_row");
    expect(body.error).toContain("baris kosong");
  });

  it("refuses Konsolidasi when any ledger is broken", async () => {
    const fake = richFake();
    fake.sheets.get("KAS DANSOS")!.rows.push(["01/02/2026", "Salah saldo", 0, 0, 1, ""]);
    state.deps = createHarness(fake).deps;

    const response = await GET(request("laporan=konsolidasi&tahun=2026"));
    expect(response.status).toBe(409);
    const body = await jsonOf(response);
    expect(body.code).toBe("ledger_broken");
    expect(body.error).toContain("Kas DANSOS");
  });

  it("returns 404 JSON when there is no cash book for Buku Kas", async () => {
    const fake = richFake();
    fake.sheets.get("BUKU")!.rows = [fake.sheets.get("BUKU")!.rows[0]];
    state.deps = createHarness(fake).deps;

    const response = await GET(request("laporan=buku-kas&tahun=2026"));
    expect(response.status).toBe(404);
    const body = await jsonOf(response);
    expect(body.code).toBe("no_books");
  });

  it("returns a readable JSON error when Google Sheets fails", async () => {
    state.deps = createHarness(richFake()).deps;
    server.use(
      http.get("https://sheets.googleapis.com/*", () =>
        HttpResponse.json({ error: { code: 500 } }, { status: 500 }),
      ),
    );
    const response = await GET(request("laporan=buku-kas&tahun=2026"));
    expect(response.status).toBe(502);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("content-disposition")).toBeNull();
    const body = await jsonOf(response);
    expect(body.code).toBe("S-500");
    expect(body.error).toContain("spreadsheet");
    expect(body.error).not.toContain("Google Sheets API");
  });

  it("returns 503 JSON when reports are not configured", async () => {
    state.googleConfigured = false;
    const response = await GET(request("laporan=buku-kas&tahun=2026"));
    expect(response.status).toBe(503);
    const body = await jsonOf(response);
    expect(body.code).toBe("not_configured");
  });
});

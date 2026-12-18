import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cookieState = vi.hoisted(() => ({ role: undefined as string | undefined }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const error = new Error(`NEXT_REDIRECT:${url}`) as Error & {
      digest: string;
    };
    error.digest = `NEXT_REDIRECT;replace;${url};307;`;
    throw error;
  },
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "kasrt_demo_role" && cookieState.role
        ? { name, value: cookieState.role }
        : undefined,
    set: (name: string, value: string) => {
      if (name === "kasrt_demo_role") cookieState.role = value;
    },
    delete: (name: string) => {
      if (name === "kasrt_demo_role") cookieState.role = undefined;
    },
    getAll: () => [],
  }),
}));

import { createTransactionAction } from "@/app/actions/transactions";
import { IDLE_STATE } from "@/lib/server/action-result";
import { isDemoMode } from "@/lib/server/demo";
import { getSheetServiceDeps } from "@/lib/server/sheets";
import {
  DEMO_BOOK_IDS,
  getDemoDeps,
  resetDemoStore,
} from "@/lib/demo/sheets";
import { getTransferStatuses, listBooks } from "@/lib/sheets/service";

const ENV_KEYS = ["LOCAL_DEMO", "NODE_ENV"] as const;
const saved: Record<string, string | undefined> = {};

function setNodeEnv(value: string): void {
  (process.env as Record<string, string | undefined>).NODE_ENV = value;
}

function restoreEnv(key: string, value: string | undefined): void {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) delete env[key];
  else env[key] = value;
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

function newTransactionForm(description: string): FormData {
  return form({
    id: crypto.randomUUID(),
    bookId: DEMO_BOOK_IDS.rt,
    type: "out",
    date: "2026-01-21",
    description,
    amount: "50.000",
  });
}

beforeEach(() => {
  for (const key of ENV_KEYS) saved[key] = process.env[key];
  process.env.LOCAL_DEMO = "true";
  setNodeEnv("development");
  cookieState.role = undefined;
  resetDemoStore();
});

afterEach(() => {
  for (const key of ENV_KEYS) restoreEnv(key, saved[key]);
  resetDemoStore();
});

describe("LOCAL_DEMO flag", () => {
  it("is off without the explicit flag", () => {
    delete process.env.LOCAL_DEMO;
    expect(isDemoMode()).toBe(false);
  });

  it("is on with the flag in development", () => {
    expect(isDemoMode()).toBe(true);
  });

  it("throws instead of silently enabling the demo in production", () => {
    setNodeEnv("production");
    expect(() => isDemoMode()).toThrow(/produksi/);
    expect(() => getSheetServiceDeps()).toThrow(/produksi/);
  });

  it("stays off in production when the flag is absent", () => {
    delete process.env.LOCAL_DEMO;
    setNodeEnv("production");
    expect(isDemoMode()).toBe(false);
  });
});

describe("demo Sheets store", () => {
  it("builds service dependencies without Google credentials", () => {
    delete process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    delete process.env.GOOGLE_PRIVATE_KEY;
    delete process.env.GOOGLE_SPREADSHEET_ID;
    const deps = getSheetServiceDeps();
    expect(deps.ledgers).toBeDefined();
  });

  it("seeds three books, a few KK rows, and an incomplete transfer", async () => {
    const deps = getDemoDeps();
    const books = await listBooks(deps);
    expect(books.map((book) => book.name)).toEqual([
      "Kas RT",
      "Kas DANSOS",
      "Kas 17-an",
    ]);

    const rt = await deps.ledgers.read("KAS RT");
    expect(rt.broken).toBeNull();
    // 5 original rows plus the 6 income rows of the sample iuran receipt.
    expect(rt.rows.length).toBe(11);

    const households = await deps.households.list();
    expect(households.length).toBe(5);

    const statuses = await getTransferStatuses(deps);
    expect([...statuses.values()].some((status) => !status.complete)).toBe(true);
  });

  it("writes a demo server action to the in-memory store", async () => {
    const state = await createTransactionAction(
      IDLE_STATE,
      newTransactionForm("Beli sapu"),
    );

    expect(state.status).toBe("success");

    // A fresh dependency bundle sees the same global store.
    const { rows } = await getDemoDeps().ledgers.read("KAS RT", { fresh: true });
    expect(rows.at(-1)?.description).toBe("Beli sapu");
    expect(rows.at(-1)?.amountOut).toBe(50000);
  });

  it("keeps Ketua RT read-only in demo mode", async () => {
    cookieState.role = "ketua_rt";

    const state = await createTransactionAction(
      IDLE_STATE,
      newTransactionForm("Tidak boleh tersimpan"),
    );

    expect(state.status).toBe("error");
    expect(state.message).toContain("Hanya Bendahara");

    const { rows } = await getDemoDeps().ledgers.read("KAS RT", { fresh: true });
    expect(rows.some((row) => row.description === "Tidak boleh tersimpan")).toBe(
      false,
    );
  });
});

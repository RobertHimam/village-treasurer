import { beforeEach, describe, expect, it, vi } from "vitest";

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
vi.mock("@/lib/supabase/server", () => ({
  getSession: vi.fn(),
  createSupabaseServerClient: vi.fn(),
  roleLabel: (role: string) => role,
}));

import { getSession } from "@/lib/supabase/server";
import {
  createBookAction,
  deleteBookAction,
  updateBookAction,
} from "@/app/actions/books";
import {
  createHouseholdAction,
  deleteHouseholdAction,
  updateHouseholdAction,
} from "@/app/actions/kk";
import {
  createTransactionAction,
  deleteTransactionAction,
  updateTransactionAction,
} from "@/app/actions/transactions";
import { createTransferAction } from "@/app/actions/transfers";
import {
  cancelDuesPaymentAction,
  createDuesPaymentAction,
  createRateAction,
  resumeDuesPaymentAction,
} from "@/app/actions/dues";
import { IDLE_STATE } from "@/lib/server/action-result";

const sessionMock = vi.mocked(getSession);

function form(fields: Record<string, string> = {}): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

/** Every mutating server action, with a minimal valid form. */
const MUTATIONS: Array<{
  name: string;
  run: () => Promise<{ status: string; message?: string }>;
}> = [
  {
    name: "createBookAction",
    run: () => createBookAction(IDLE_STATE, form({ name: "Kas X" })),
  },
  {
    name: "updateBookAction",
    run: () => updateBookAction(IDLE_STATE, form({ id: "b1", name: "Kas X" })),
  },
  {
    name: "deleteBookAction",
    run: () => deleteBookAction(IDLE_STATE, form({ id: "b1" })),
  },
  {
    name: "createHouseholdAction",
    run: () =>
      createHouseholdAction(
        IDLE_STATE,
        form({ houseNo: "A1", headName: "Budi" }),
      ),
  },
  {
    name: "updateHouseholdAction",
    run: () =>
      updateHouseholdAction(
        IDLE_STATE,
        form({ id: "k1", houseNo: "A1", headName: "Budi" }),
      ),
  },
  {
    name: "deleteHouseholdAction",
    run: () => deleteHouseholdAction(IDLE_STATE, form({ id: "k1" })),
  },
  {
    name: "createTransactionAction",
    run: () =>
      createTransactionAction(
        IDLE_STATE,
        form({
          id: crypto.randomUUID(),
          bookId: "b1",
          type: "in",
          date: "2026-12-02",
          description: "Tes",
          amount: "1000",
        }),
      ),
  },
  {
    name: "updateTransactionAction",
    run: () =>
      updateTransactionAction(
        IDLE_STATE,
        form({
          id: crypto.randomUUID(),
          bookId: "b1",
          type: "in",
          date: "2026-12-02",
          description: "Tes",
          amount: "1000",
        }),
      ),
  },
  {
    name: "deleteTransactionAction",
    run: () =>
      deleteTransactionAction(IDLE_STATE, form({ id: "t1", bookId: "b1" })),
  },
  {
    name: "createTransferAction",
    run: () =>
      createTransferAction(
        IDLE_STATE,
        form({
          outId: crypto.randomUUID(),
          inId: crypto.randomUUID(),
          sourceBookId: "b1",
          destinationBookId: "b2",
          date: "2026-12-02",
          description: "Tes",
          amount: "1000",
        }),
      ),
  },
  {
    name: "createRateAction",
    run: () =>
      createRateAction(
        IDLE_STATE,
        form({
          year: "2027",
          effectiveFrom: "2027-01-01",
          total: "70.000",
          kasRt: "61.000",
          dansos: "6.000",
          seventeen: "3.000",
        }),
      ),
  },
  {
    name: "createDuesPaymentAction",
    run: () =>
      createDuesPaymentAction(
        IDLE_STATE,
        form({
          id: crypto.randomUUID(),
          householdId: "k1",
          date: "2026-12-02",
          periods: "2026-11",
          amount: "65.000",
        }),
      ),
  },
  {
    name: "resumeDuesPaymentAction",
    run: () =>
      resumeDuesPaymentAction(
        IDLE_STATE,
        form({ id: crypto.randomUUID() }),
      ),
  },
  {
    name: "cancelDuesPaymentAction",
    run: () =>
      cancelDuesPaymentAction(
        IDLE_STATE,
        form({ id: crypto.randomUUID() }),
      ),
  },
];

describe("authorization: ketua_rt is read-only (K1)", () => {
  beforeEach(() => {
    sessionMock.mockResolvedValue({
      status: "ok",
      user: { id: "u1", email: "ketua@example.com", role: "ketua_rt" },
    });
  });

  for (const mutation of MUTATIONS) {
    it(`rejects ${mutation.name}`, async () => {
      const state = await mutation.run();
      expect(state.status).toBe("error");
      expect(state.message).toMatch(/Hanya Bendahara/);
    });
  }
});

describe("authorization: an account without a usable profile is denied (K1)", () => {
  beforeEach(() => {
    sessionMock.mockResolvedValue({
      status: "no_profile",
      email: "baru@example.com",
    });
  });

  for (const mutation of MUTATIONS) {
    it(`redirects ${mutation.name} to the no-access page`, async () => {
      await expect(mutation.run()).rejects.toMatchObject({
        digest: expect.stringContaining("NEXT_REDIRECT"),
      });
    });
  }
});

describe("authorization: anonymous users are sent to login", () => {
  beforeEach(() => {
    sessionMock.mockResolvedValue({ status: "anonymous" });
  });

  it("redirects a mutation to /login", async () => {
    await expect(MUTATIONS[0].run()).rejects.toMatchObject({
      digest: expect.stringContaining("/login"),
    });
  });
});

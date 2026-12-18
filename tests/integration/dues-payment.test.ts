import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import {
  DuplicateIdError,
  DuesPaymentPendingError,
  NotFoundError,
  ValidationError,
  VerificationError,
} from "@/lib/server/errors";
import {
  cancelDuesPayment,
  createDuesPayment,
  createRate,
  getArrears,
  getReceipt,
  listDuesRows,
  listPendingDues,
  listRates,
  listReceipts,
  resumeDuesPayment,
} from "@/lib/sheets/service";
import type { DuesPaymentDraft } from "@/lib/domain/types";
import {
  ACTOR,
  createHarness,
  registerFakeSpreadsheet,
  server,
  type TestHarness,
} from "../helpers/sheets-fixture";

const RATE_ID = "f0000000-0000-4000-8000-000000000001";
const KK_ID = "c0000000-0000-4000-8000-000000000001";
const KK_ID_2 = "c0000000-0000-4000-8000-000000000002";

const LEDGER_TABS = ["KAS RT", "KAS DANSOS", "KAS 17 AGUSTUS"];

function seedDues(harness: TestHarness): void {
  harness.fake.sheets
    .get("TARIF")!
    .rows.push([RATE_ID, 2026, "2026-01-01", 65000, 57000, 5000, 3000]);
  harness.fake.sheets.get("KK")!.rows.push(
    [KK_ID, "01", "Budi Santoso", "TRUE", "2024-01-01"],
    [KK_ID_2, "03", "Siti Aminah", "TRUE", "2024-01-01"],
  );
}

function appends(harness: TestHarness, tab: string) {
  return harness.fake.calls.filter(
    (call) => call.method === "POST" && call.range === `'${tab}'!A1`,
  );
}

/** Rows carried by one append call: `{ values: [...] }` is the recorded body. */
function appendedRows(call: { body?: unknown } | undefined): unknown[][] {
  const body = call?.body as { values?: unknown[][] } | undefined;
  return body?.values ?? [];
}

function draft(overrides: Partial<DuesPaymentDraft> = {}): DuesPaymentDraft {
  return {
    id: crypto.randomUUID(),
    householdId: KK_ID,
    date: "2026-12-02",
    periods: [
      { year: 2026, month: 10 },
      { year: 2026, month: 11 },
    ],
    amount: 130000,
    ...overrides,
  };
}

describe("one payment writes once per tab (ADR 0015)", () => {
  it("appends exactly four times for a two-period payment, inside the lock", async () => {
    const harness = createHarness();
    seedDues(harness);

    const result = await createDuesPayment(harness.deps, ACTOR, draft());

    expect(result.receiptNo).toBe("KT-202612-0001");
    expect(appends(harness, "IURAN")).toHaveLength(1);
    for (const tab of LEDGER_TABS) {
      expect(appends(harness, tab), tab).toHaveLength(1);
    }
    // The IURAN append must carry both periods in one call.
    expect(appendedRows(appends(harness, "IURAN")[0])).toHaveLength(2);
    expect(appendedRows(appends(harness, "KAS RT")[0])).toHaveLength(2);
    expect(
      harness.timeline.some((entry) =>
        entry.startsWith(`lock:acquire:${ACTOR.email}:iuran:`),
      ),
    ).toBe(true);
  });

  it("writes one IURAN row per period and three ledger rows per period", async () => {
    const harness = createHarness();
    seedDues(harness);
    const payment = draft();

    await createDuesPayment(harness.deps, ACTOR, payment);

    const rows = await listDuesRows(harness.deps);
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.month)).toEqual([10, 11]);
    expect(rows[0]).toMatchObject({
      id: payment.id,
      receiptNo: "KT-202612-0001",
      householdId: KK_ID,
      date: "2026-12-02",
      year: 2026,
      amount: 65000,
      rateId: RATE_ID,
      recordedBy: ACTOR.email,
    });

    // Kas RT: two income rows of 57.000, balances chained from the last row.
    const rt = await harness.deps.ledgers.read("KAS RT", { fresh: true });
    expect(rt.rows).toHaveLength(4);
    expect(rt.rows[2]).toMatchObject({
      amountIn: 57000,
      amountOut: 0,
      balance: 12490800,
    });
    // House numbers come back as numbers through USER_ENTERED ("01" -> 1).
    expect(rt.rows[2].description).toMatch(
      /^Iuran 10\/2026 - \d+ Budi Santoso \(KT-202612-0001\)$/,
    );
    expect(rt.rows[3]).toMatchObject({ amountIn: 57000, balance: 12547800 });

    const dansos = await harness.deps.ledgers.read("KAS DANSOS", {
      fresh: true,
    });
    expect(dansos.rows.at(-1)).toMatchObject({
      amountIn: 5000,
      balance: 10578000,
    });
    expect(dansos.rows.at(-1)?.description).toContain("Iuran 11/2026");
    expect(dansos.rows.at(-1)?.description).toContain("KT-202612-0001");

    const seventeen = await harness.deps.ledgers.read("KAS 17 AGUSTUS", {
      fresh: true,
    });
    expect(seventeen.rows.at(-1)).toMatchObject({
      amountIn: 3000,
      balance: 1248000,
    });

    // Receipt total = IURAN rows = cash rows of the three books (PRD 4.2).
    const receipt = await getReceipt(harness.deps, "KT-202612-0001");
    expect(receipt.total).toBe(130000);
    expect(receipt.split).toEqual({
      kasRt: 114000,
      dansos: 10000,
      seventeen: 6000,
    });
    const cashTotal =
      rt.rows[2].amountIn +
      rt.rows[3].amountIn +
      dansos.rows.at(-1)!.amountIn * 2 +
      seventeen.rows.at(-1)!.amountIn * 2;
    expect(cashTotal).toBe(receipt.total);

    const audit = await harness.deps.audit.list({ fresh: true });
    const entry = audit.find(
      (item) => item.entitas === "iuran" && item.aksi === "create",
    );
    expect(entry?.nilaiBaru).toContain("KT-202612-0001");
    expect(entry?.nilaiBaru).toContain("Budi Santoso");
  });
});

describe("payment validation on the server (ADR 0010)", () => {
  it("refuses an amount that is not exactly the period rates", async () => {
    const harness = createHarness();
    seedDues(harness);

    await expect(
      createDuesPayment(harness.deps, ACTOR, draft({ amount: 129000 })),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(appends(harness, "IURAN")).toHaveLength(0);
    expect(appends(harness, "KAS RT")).toHaveLength(0);
  });

  it("refuses a payment date in the future", async () => {
    const harness = createHarness();
    seedDues(harness);

    await expect(
      createDuesPayment(harness.deps, ACTOR, draft({ date: "2026-12-03" })),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(appends(harness, "IURAN")).toHaveLength(0);
  });

  it("refuses to settle the same period twice for one KK", async () => {
    const harness = createHarness();
    seedDues(harness);

    await createDuesPayment(harness.deps, ACTOR, draft());
    await expect(
      createDuesPayment(
        harness.deps,
        ACTOR,
        draft({
          periods: [{ year: 2026, month: 11 }],
          amount: 65000,
        }),
      ),
    ).rejects.toThrow(/sudah dibayar/);
    expect(await listDuesRows(harness.deps)).toHaveLength(2);
    expect(appends(harness, "IURAN")).toHaveLength(1);
  });

  it("allows another KK to pay the same period", async () => {
    const harness = createHarness();
    seedDues(harness);

    await createDuesPayment(harness.deps, ACTOR, draft());
    const second = await createDuesPayment(
      harness.deps,
      ACTOR,
      draft({ householdId: KK_ID_2 }),
    );
    expect(second.receiptNo).toBe("KT-202612-0002");
    expect(await listDuesRows(harness.deps)).toHaveLength(4);
  });
});

describe("idempotency and verification (ADR 0015)", () => {
  it("never writes twice for the same payment id", async () => {
    const harness = createHarness();
    seedDues(harness);
    const payment = draft();

    await createDuesPayment(harness.deps, ACTOR, payment);
    await expect(
      createDuesPayment(harness.deps, ACTOR, payment),
    ).rejects.toBeInstanceOf(DuplicateIdError);

    expect(appends(harness, "IURAN")).toHaveLength(1);
    for (const tab of LEDGER_TABS) {
      expect(appends(harness, tab), tab).toHaveLength(1);
    }
    expect(await listDuesRows(harness.deps)).toHaveLength(2);
  });

  it("stops on a balance mismatch and does not append again", async () => {
    const harness = createHarness();
    seedDues(harness);
    // First verification (KAS RT) passes, second (KAS DANSOS) fails.
    harness.fake.verificationFailOnCall = 2;
    const payment = draft();

    await expect(
      createDuesPayment(harness.deps, ACTOR, payment),
    ).rejects.toBeInstanceOf(VerificationError);

    expect(appends(harness, "IURAN")).toHaveLength(1);
    for (const tab of LEDGER_TABS) {
      expect(appends(harness, tab), tab).toHaveLength(1);
    }

    const audit = await harness.deps.audit.list({ fresh: true });
    expect(
      audit.some(
        (item) => item.entitas === "iuran" && item.aksi === "failure",
      ),
    ).toBe(true);
    // The pending marker records the rows, so recovery is possible.
    const pending = await listPendingDues(harness.deps);
    expect(pending.map((item) => item.paymentId)).toContain(payment.id);

    // A blind retry must not append a second time and must say how to recover.
    await expect(
      createDuesPayment(harness.deps, ACTOR, payment),
    ).rejects.toBeInstanceOf(DuesPaymentPendingError);
    expect(appends(harness, "IURAN")).toHaveLength(1);
    for (const tab of LEDGER_TABS) {
      expect(appends(harness, tab), tab).toHaveLength(1);
    }
  });

  it("keeps the receipt rows when a later ledger append fails", async () => {
    const harness = createHarness();
    seedDues(harness);
    const payment = draft();

    server.use(
      http.post("https://sheets.googleapis.com/*", ({ request }) => {
        const url = new URL(request.url);
        const path = decodeURIComponent(url.pathname);
        if (
          path.includes("'KAS DANSOS'!A1") &&
          url.searchParams.has("valueInputOption")
        ) {
          return HttpResponse.json({ error: "boom" }, { status: 500 });
        }
        return harness.fake.respond(request);
      }),
    );

    await expect(
      createDuesPayment(harness.deps, ACTOR, payment),
    ).rejects.toBeInstanceOf(DuesPaymentPendingError);

    expect(appends(harness, "IURAN")).toHaveLength(1);
    expect(appends(harness, "KAS RT")).toHaveLength(1);
    expect(appends(harness, "KAS DANSOS")).toHaveLength(0);

    // The pending marker is readable and says exactly what is missing.
    const pending = await listPendingDues(harness.deps);
    const marker = pending.find((item) => item.paymentId === payment.id);
    expect(marker).toBeDefined();
    expect(marker?.written).toEqual({
      IURAN: "2/2",
      "KAS RT": "2/2",
      "KAS DANSOS": "0/2",
      "KAS 17 AGUSTUS": "0/2",
    });

    // A blind retry is refused while the marker is pending…
    await expect(
      createDuesPayment(harness.deps, ACTOR, payment),
    ).rejects.toBeInstanceOf(DuesPaymentPendingError);
    expect(appends(harness, "IURAN")).toHaveLength(1);

    // …and resuming writes only the missing tabs, never the IURAN rows again.
    server.resetHandlers();
    registerFakeSpreadsheet(harness.fake);
    const resumed = await resumeDuesPayment(harness.deps, ACTOR, payment.id);
    expect(resumed.receiptNo).toBe("KT-202612-0001");
    expect(appends(harness, "IURAN")).toHaveLength(1);
    for (const tab of LEDGER_TABS) {
      expect(appends(harness, tab), tab).toHaveLength(1);
    }
    expect(await listDuesRows(harness.deps)).toHaveLength(2);

    const dansos = await harness.deps.ledgers.read("KAS DANSOS", {
      fresh: true,
    });
    expect(dansos.rows.at(-1)).toMatchObject({ amountIn: 5000, balance: 10578000 });
    const seventeen = await harness.deps.ledgers.read("KAS 17 AGUSTUS", {
      fresh: true,
    });
    expect(seventeen.rows.at(-1)).toMatchObject({ amountIn: 3000, balance: 1248000 });

    // Once final, the same id is refused as already saved.
    await expect(
      createDuesPayment(harness.deps, ACTOR, payment),
    ).rejects.toBeInstanceOf(DuplicateIdError);
    expect(await listPendingDues(harness.deps)).toHaveLength(0);
  });

  it("does not append again when resuming a payment that failed verification", async () => {
    const harness = createHarness();
    seedDues(harness);
    harness.fake.verificationFailOnCall = 2;
    const payment = draft();

    await expect(
      createDuesPayment(harness.deps, ACTOR, payment),
    ).rejects.toBeInstanceOf(VerificationError);
    const before = {
      iuran: appends(harness, "IURAN").length,
      rt: appends(harness, "KAS RT").length,
      dansos: appends(harness, "KAS DANSOS").length,
      seventeen: appends(harness, "KAS 17 AGUSTUS").length,
    };

    // All four tabs are complete, so resuming must only re-verify: a real
    // mismatch here stops without appending a single row again.
    harness.fake.verificationOverride = -999999;
    await expect(
      resumeDuesPayment(harness.deps, ACTOR, payment.id),
    ).rejects.toBeInstanceOf(VerificationError);
    expect(appends(harness, "IURAN")).toHaveLength(before.iuran);
    expect(appends(harness, "KAS RT")).toHaveLength(before.rt);
    expect(appends(harness, "KAS DANSOS")).toHaveLength(before.dansos);
    expect(appends(harness, "KAS 17 AGUSTUS")).toHaveLength(before.seventeen);
    // Still recoverable, never silently final.
    expect((await listPendingDues(harness.deps)).map((item) => item.paymentId)).toContain(
      payment.id,
    );
  });

  it("cancels a payment that failed verification and restores the books", async () => {
    const harness = createHarness();
    seedDues(harness);
    const before = {
      rt: (await harness.deps.ledgers.read("KAS RT", { fresh: true })).rows.length,
      dansos: (await harness.deps.ledgers.read("KAS DANSOS", { fresh: true })).rows
        .length,
    };
    harness.fake.verificationFailOnCall = 2;
    const payment = draft();

    await expect(
      createDuesPayment(harness.deps, ACTOR, payment),
    ).rejects.toBeInstanceOf(VerificationError);

    await cancelDuesPayment(harness.deps, ACTOR, payment.id);

    expect(await listDuesRows(harness.deps)).toHaveLength(0);
    const rt = await harness.deps.ledgers.read("KAS RT", { fresh: true });
    const dansos = await harness.deps.ledgers.read("KAS DANSOS", {
      fresh: true,
    });
    expect(rt.rows).toHaveLength(before.rt);
    expect(dansos.rows).toHaveLength(before.dansos);
    expect(rt.broken).toBeNull();
    expect(dansos.broken).toBeNull();
    expect(await listPendingDues(harness.deps)).toHaveLength(0);
  });

  it("reserves the receipt number of a pending payment", async () => {
    const harness = createHarness();
    seedDues(harness);

    // IURAN append fails entirely: the marker owns KT-202612-0001 but no row
    // exists yet (P1, Senku re-review).
    server.use(
      http.post("https://sheets.googleapis.com/*", ({ request }) => {
        const url = new URL(request.url);
        const path = decodeURIComponent(url.pathname);
        if (
          path.includes("'IURAN'!A1") &&
          url.searchParams.has("valueInputOption")
        ) {
          return HttpResponse.json({ error: "boom" }, { status: 500 });
        }
        return harness.fake.respond(request);
      }),
    );
    const first = draft();
    await expect(
      createDuesPayment(harness.deps, ACTOR, first),
    ).rejects.toBeInstanceOf(DuesPaymentPendingError);

    const pending = await listPendingDues(harness.deps);
    expect(pending.map((item) => item.receiptNo)).toEqual(["KT-202612-0001"]);
    expect(await listDuesRows(harness.deps)).toHaveLength(0);

    server.resetHandlers();
    registerFakeSpreadsheet(harness.fake);

    // Another KK, other periods: must not take the reserved number.
    const second = await createDuesPayment(
      harness.deps,
      ACTOR,
      draft({ householdId: KK_ID_2 }),
    );
    expect(second.receiptNo).toBe("KT-202612-0002");

    // Finishing the first keeps both receipts separate.
    const resumed = await resumeDuesPayment(harness.deps, ACTOR, first.id);
    expect(resumed.receiptNo).toBe("KT-202612-0001");

    const receipts = await listReceipts(harness.deps);
    expect(receipts).toHaveLength(2);
    expect(receipts.map((item) => item.number).sort()).toEqual([
      "KT-202612-0001",
      "KT-202612-0002",
    ]);
    const firstReceipt = await getReceipt(harness.deps, "KT-202612-0001");
    expect(firstReceipt.household.id).toBe(KK_ID);
    const secondReceipt = await getReceipt(harness.deps, "KT-202612-0002");
    expect(secondReceipt.household.id).toBe(KK_ID_2);
  });

  it("refuses to finish a payment whose receipt number was taken", async () => {
    const harness = createHarness();
    seedDues(harness);

    server.use(
      http.post("https://sheets.googleapis.com/*", ({ request }) => {
        const url = new URL(request.url);
        const path = decodeURIComponent(url.pathname);
        if (
          path.includes("'IURAN'!A1") &&
          url.searchParams.has("valueInputOption")
        ) {
          return HttpResponse.json({ error: "boom" }, { status: 500 });
        }
        return harness.fake.respond(request);
      }),
    );
    const first = draft();
    await expect(
      createDuesPayment(harness.deps, ACTOR, first),
    ).rejects.toBeInstanceOf(DuesPaymentPendingError);
    server.resetHandlers();
    registerFakeSpreadsheet(harness.fake);

    // Simulate a sheet where another payment already uses that number, e.g. a
    // manual row or a payment written before this fix.
    const iuran = harness.fake.sheets.get("IURAN")!;
    iuran.rows.push([
      crypto.randomUUID(),
      "KT-202612-0001",
      KK_ID_2,
      "01/12/2026",
      2026,
      9,
      65000,
      RATE_ID,
      ACTOR.email,
    ]);

    await expect(
      resumeDuesPayment(harness.deps, ACTOR, first.id),
    ).rejects.toThrow(/sudah dipakai pembayaran lain/);
    // Nothing appended: still the single foreign row.
    expect(await listDuesRows(harness.deps)).toHaveLength(1);
    expect((await listPendingDues(harness.deps)).map((item) => item.paymentId)).toContain(
      first.id,
    );
  });

  it("refuses to cancel when a foreign row sits between payment rows", async () => {
    const harness = createHarness();
    seedDues(harness);
    const payment = draft();

    server.use(
      http.post("https://sheets.googleapis.com/*", ({ request }) => {
        const url = new URL(request.url);
        const path = decodeURIComponent(url.pathname);
        if (
          path.includes("'KAS DANSOS'!A1") &&
          url.searchParams.has("valueInputOption")
        ) {
          return HttpResponse.json({ error: "boom" }, { status: 500 });
        }
        return harness.fake.respond(request);
      }),
    );
    await expect(
      createDuesPayment(harness.deps, ACTOR, payment),
    ).rejects.toBeInstanceOf(DuesPaymentPendingError);
    server.resetHandlers();
    registerFakeSpreadsheet(harness.fake);

    // Two IURAN rows of this payment; a manual row typed between them.
    const iuran = harness.fake.sheets.get("IURAN")!;
    expect(iuran.rows).toHaveLength(3);
    iuran.rows.splice(2, 0, [
      crypto.randomUUID(),
      "KT-202612-0099",
      KK_ID_2,
      "01/12/2026",
      2026,
      9,
      65000,
      RATE_ID,
      ACTOR.email,
    ]);
    const before = iuran.rows.map((row) => [...row]);
    const beforeLedgers = new Map<string, number>();
    for (const tab of LEDGER_TABS) {
      beforeLedgers.set(
        tab,
        (await harness.deps.ledgers.read(tab, { fresh: true })).rows.length,
      );
    }

    await expect(
      cancelDuesPayment(harness.deps, ACTOR, payment.id),
    ).rejects.toThrow(/Ada baris lain di antara baris IURAN/);

    // Nothing deleted anywhere: IURAN and the three books are untouched.
    expect(iuran.rows).toEqual(before);
    for (const tab of LEDGER_TABS) {
      const rows = await harness.deps.ledgers.read(tab, { fresh: true });
      expect(rows.rows, tab).toHaveLength(beforeLedgers.get(tab) ?? 0);
      expect(rows.broken).toBeNull();
    }
    // Still pending: the treasurer can fix the sheet and retry.
    expect((await listPendingDues(harness.deps)).map((item) => item.paymentId)).toContain(
      payment.id,
    );
  });

  it("refuses a fresh payment for periods held by a pending one", async () => {
    const harness = createHarness();
    seedDues(harness);
    const first = draft();

    server.use(
      http.post("https://sheets.googleapis.com/*", ({ request }) => {
        const url = new URL(request.url);
        const path = decodeURIComponent(url.pathname);
        if (
          path.includes("'KAS DANSOS'!A1") &&
          url.searchParams.has("valueInputOption")
        ) {
          return HttpResponse.json({ error: "boom" }, { status: 500 });
        }
        return harness.fake.respond(request);
      }),
    );
    await expect(
      createDuesPayment(harness.deps, ACTOR, first),
    ).rejects.toBeInstanceOf(DuesPaymentPendingError);
    server.resetHandlers();
    registerFakeSpreadsheet(harness.fake);

    // Same KK, one of the same periods, a new id: refused with the receipt to
    // recover instead of a misleading "sudah dibayar".
    await expect(
      createDuesPayment(harness.deps, ACTOR, {
        ...draft(),
        periods: [{ year: 2026, month: 11 }],
        amount: 65000,
      }),
    ).rejects.toThrow(/Masih ada pembayaran tertunda KT-202612-0001/);
    expect(appends(harness, "IURAN")).toHaveLength(1);
  });

  it("cancels a half-written payment and restores the books", async () => {
    const harness = createHarness();
    seedDues(harness);
    const payment = draft();
    const before = {
      rt: await harness.deps.ledgers.read("KAS RT", { fresh: true }),
      dues: await listDuesRows(harness.deps),
    };

    server.use(
      http.post("https://sheets.googleapis.com/*", ({ request }) => {
        const url = new URL(request.url);
        const path = decodeURIComponent(url.pathname);
        if (
          path.includes("'KAS DANSOS'!A1") &&
          url.searchParams.has("valueInputOption")
        ) {
          return HttpResponse.json({ error: "boom" }, { status: 500 });
        }
        return harness.fake.respond(request);
      }),
    );
    await expect(
      createDuesPayment(harness.deps, ACTOR, payment),
    ).rejects.toBeInstanceOf(DuesPaymentPendingError);

    server.resetHandlers();
    registerFakeSpreadsheet(harness.fake);
    const result = await cancelDuesPayment(harness.deps, ACTOR, payment.id);
    expect(result.receiptNo).toBe("KT-202612-0001");
    expect(result.deleted.length).toBeGreaterThan(0);

    // IURAN rows are gone and KAS RT is back to its pre-payment length.
    expect(await listDuesRows(harness.deps)).toHaveLength(before.dues.length);
    const rt = await harness.deps.ledgers.read("KAS RT", { fresh: true });
    expect(rt.rows).toHaveLength(before.rt.rows.length);
    expect(rt.broken).toBeNull();
    expect(await listPendingDues(harness.deps)).toHaveLength(0);

    // The periods are free again and the id can be reused for a fresh payment.
    const retry = await createDuesPayment(harness.deps, ACTOR, payment);
    expect(retry.receiptNo).toBe("KT-202612-0001");
    expect(await listDuesRows(harness.deps)).toHaveLength(2);
  });
});

describe("receipt numbering and reopening (ADR 0010)", () => {
  it("numbers receipts from the payment date, one sequence per month", async () => {
    const harness = createHarness();
    seedDues(harness);

    const first = await createDuesPayment(harness.deps, ACTOR, draft());
    const second = await createDuesPayment(
      harness.deps,
      ACTOR,
      draft({ householdId: KK_ID_2 }),
    );
    const older = await createDuesPayment(
      harness.deps,
      ACTOR,
      draft({
        date: "2026-11-20",
        periods: [{ year: 2026, month: 9 }],
        amount: 65000,
      }),
    );

    expect(first.receiptNo).toBe("KT-202612-0001");
    expect(second.receiptNo).toBe("KT-202612-0002");
    expect(older.receiptNo).toBe("KT-202611-0001");

    const receipts = await listReceipts(harness.deps);
    expect(receipts.map((item) => item.number)).toEqual([
      "KT-202612-0002",
      "KT-202612-0001",
      "KT-202611-0001",
    ]);
  });

  it("reopens a receipt with its KK, periods, split and treasurer", async () => {
    const harness = createHarness();
    seedDues(harness);
    await createDuesPayment(harness.deps, ACTOR, draft());

    const receipt = await getReceipt(harness.deps, "KT-202612-0001");
    expect(receipt.household.headName).toBe("Budi Santoso");
    expect(receipt.household.active).toBe(true);
    expect(receipt.date).toBe("2026-12-02");
    expect(receipt.recordedBy).toBe(ACTOR.email);
    expect(receipt.periods.map((period) => period.month)).toEqual([10, 11]);
    expect(receipt.total).toBe(130000);

    // Only this KK's receipts when filtered, as the KK history shows.
    const only = await listReceipts(harness.deps, KK_ID);
    expect(only).toHaveLength(1);

    await expect(getReceipt(harness.deps, "KT-202612-9999")).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(getReceipt(harness.deps, "bukan-kuitansi")).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});

describe("arrears are derived from the written payment (ADR 0011)", () => {
  it("drops the paid periods and keeps the rest at the original rate", async () => {
    const harness = createHarness();
    seedDues(harness);
    await createDuesPayment(harness.deps, ACTOR, draft());

    const view = await getArrears(harness.deps, 2026);
    const first = view.entries[0];
    expect(first.household.id).toBe(KK_ID);
    // January–September unpaid at 65.000; October and November are paid.
    expect(first.unpaid.map((item) => item.month)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    expect(first.total).toBe(585000);

    const second = view.entries[1];
    expect(second.household.id).toBe(KK_ID_2);
    expect(second.total).toBe(715000);

    const matrix = view.matrix.find((row) => row.household.id === KK_ID);
    expect(matrix?.cells[9]).toEqual({ month: 10, state: "paid" });
    expect(matrix?.cells[10]).toEqual({ month: 11, state: "paid" });
    expect(matrix?.cells[11]).toEqual({ month: 12, state: "not_due" });
    expect(matrix?.cells[0]).toEqual({ month: 1, state: "unpaid" });
    expect(view.missingRates).toHaveLength(0);
  });
});

describe("rate rows are append-only (ADR 0007)", () => {
  it("adds a new row and never edits the old one", async () => {
    const harness = createHarness();
    seedDues(harness);

    const created = await createRate(harness.deps, ACTOR, {
      year: 2026,
      effectiveFrom: "2026-07-01",
      total: 70000,
      kasRt: 61000,
      dansos: 6000,
      seventeen: 3000,
    });

    expect(created.id).not.toBe(RATE_ID);
    expect(appends(harness, "TARIF")).toHaveLength(1);
    expect(harness.fake.sheets.get("TARIF")!.rows[1]).toEqual([
      RATE_ID,
      2026,
      "2026-01-01",
      65000,
      57000,
      5000,
      3000,
    ]);

    const rates = await listRates(harness.deps);
    expect(rates).toHaveLength(2);

    // Arrears before July keep the original 65.000; from July the new rate.
    const view = await getArrears(harness.deps, 2026);
    const amounts = new Map(
      view.entries[0].unpaid.map((item) => [item.month, item.amount]),
    );
    expect(amounts.get(6)).toBe(65000);
    expect(amounts.get(7)).toBe(70000);
  });

  it("refuses two rows with the same effective date and a broken split", async () => {
    const harness = createHarness();
    seedDues(harness);

    await expect(
      createRate(harness.deps, ACTOR, {
        year: 2026,
        effectiveFrom: "2026-01-01",
        total: 65000,
        kasRt: 57000,
        dansos: 5000,
        seventeen: 3000,
      }),
    ).rejects.toThrow(/Sudah ada tarif/);

    await expect(
      createRate(harness.deps, ACTOR, {
        year: 2027,
        effectiveFrom: "2027-01-01",
        total: 70000,
        kasRt: 57000,
        dansos: 5000,
        seventeen: 3000,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    expect(appends(harness, "TARIF")).toHaveLength(0);
    expect(await listRates(harness.deps)).toHaveLength(1);
  });
});

import { describe, expect, it } from "vitest";
import {
  ChainBrokenError,
  DeleteNotAllowedError,
  DuplicateIdError,
  ValidationError,
  VerificationError,
} from "@/lib/server/errors";
import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
} from "@/lib/sheets/service";
import { FakeSpreadsheet } from "../helpers/fake-sheets";
import {
  ACTOR,
  BOOK_RT,
  auditRows,
  createHarness,
  seedSpreadsheet,
  testId,
} from "../helpers/sheets-fixture";

function withKasRtRows(extra: Array<Array<string | number>>) {
  const seed = seedSpreadsheet();
  seed["KAS RT"].rows.push(...extra);
  return createHarness(new FakeSpreadsheet(seed));
}

function ledgerCalls(harness: ReturnType<typeof createHarness>, tab: string) {
  return harness.fake.calls.filter(
    (call) => call.method === "POST" && call.range === `'${tab}'!A1`,
  );
}

describe("createTransaction write protocol", () => {
  it("follows lock -> read -> append -> verify -> audit -> release", async () => {
    const harness = createHarness();
    const id = crypto.randomUUID();

    const result = await createTransaction(harness.deps, ACTOR, {
      id,
      bookId: BOOK_RT,
      type: "out",
      date: "2026-12-02",
      description: "Beli alat kebersihan",
      amount: 200000,
    });

    expect(result).toMatchObject({ id, balance: 12233800 });

    const relevant = harness.timeline.filter(
      (event) =>
        event.startsWith("lock:") ||
        event.includes("KAS RT") ||
        event.includes("AUDIT"),
    );
    expect(relevant).toEqual([
      "lock:acquire:bendahara@example.com:" + id,
      "api:getValues:'KAS RT'!A2:F",
      "api:append:KAS RT",
      "api:getValues:'KAS RT'!E4",
      "api:append:AUDIT",
      "lock:release:bendahara@example.com:" + id,
    ]);

    const appended = ledgerCalls(harness, "KAS RT");
    expect(appended).toHaveLength(1);
    expect(appended[0].body).toEqual({
      values: [
        ["2026-12-02", "Beli alat kebersihan", "", 200000, "=E3+C4-D4", id],
      ],
    });

    const audit = auditRows(harness.fake);
    expect(audit).toHaveLength(1);
    expect(audit[0][1]).toBe(ACTOR.email);
    expect(audit[0][2]).toBe("transaksi");
    expect(audit[0][3]).toBe(id);
    expect(audit[0][4]).toBe("create");
  });

  it("writes the balance as a formula, not a static number", async () => {
    const harness = createHarness();
    await createTransaction(harness.deps, ACTOR, {
      id: crypto.randomUUID(),
      bookId: BOOK_RT,
      type: "in",
      date: "2026-12-02",
      description: "Donasi",
      amount: 50000,
    });
    const row = ledgerCalls(harness, "KAS RT")[0].body as { values: unknown[][] };
    expect(String(row.values[0][4])).toBe("=E3+C4-D4");
  });

  it("rejects a duplicate client ID without appending", async () => {
    const harness = withKasRtRows([
      ["02/12/2026", "Sudah ada", 1000, 0, 12434800, testId("dup-id")],
    ]);

    await expect(
      createTransaction(harness.deps, ACTOR, {
        id: testId("dup-id"),
        bookId: BOOK_RT,
        type: "in",
        date: "2026-12-02",
        description: "Dobel",
        amount: 1000,
      }),
    ).rejects.toBeInstanceOf(DuplicateIdError);

    expect(ledgerCalls(harness, "KAS RT")).toHaveLength(0);
    expect(auditRows(harness.fake)).toHaveLength(0);
  });

  it("blocks writing when the balance chain is broken", async () => {
    const seed = seedSpreadsheet();
    seed["KAS RT"].rows[2][4] = 999999;
    const harness = createHarness(new FakeSpreadsheet(seed));

    await expect(
      createTransaction(harness.deps, ACTOR, {
        id: crypto.randomUUID(),
        bookId: BOOK_RT,
        type: "in",
        date: "2026-12-02",
        description: "Tidak boleh masuk",
        amount: 1000,
      }),
    ).rejects.toBeInstanceOf(ChainBrokenError);

    expect(ledgerCalls(harness, "KAS RT")).toHaveLength(0);
  });

  it("records a failure in AUDIT and does not append twice when verification fails", async () => {
    const harness = createHarness();
    harness.fake.verificationOverride = 123;

    await expect(
      createTransaction(harness.deps, ACTOR, {
        id: crypto.randomUUID(),
        bookId: BOOK_RT,
        type: "in",
        date: "2026-12-02",
        description: "Akan gagal verifikasi",
        amount: 10000,
      }),
    ).rejects.toBeInstanceOf(VerificationError);

    expect(ledgerCalls(harness, "KAS RT")).toHaveLength(1);
    const audit = auditRows(harness.fake);
    expect(audit).toHaveLength(1);
    expect(audit[0][4]).toBe("failure");
    expect(audit[0][5]).toBe("saldo");

    const releaseIndex = harness.timeline.findIndex((event) =>
      event.startsWith("lock:release"),
    );
    const auditIndex = harness.timeline.findIndex(
      (event) => event === "api:append:AUDIT",
    );
    expect(releaseIndex).toBeGreaterThan(auditIndex);
  });
});

describe("updateTransaction", () => {
  it("updates the row, recalculates later balances and audits old -> new", async () => {
    const harness = withKasRtRows([
      ["02/12/2026", "Awal", 100000, 0, 12533800, testId("edit-id")],
      ["03/12/2026", "Berikutnya", 500, 0, 12534300, testId("after-id")],
    ]);

    const result = await updateTransaction(harness.deps, ACTOR, {
      id: testId("edit-id"),
      bookId: BOOK_RT,
      type: "in",
      date: "2026-12-02",
      description: "Diperbaiki",
      amount: 250000,
    });

    expect(result.balance).toBe(12684300);

    const rowUpdate = harness.fake.calls.find(
      (call) => call.method === "PUT" && call.range === "'KAS RT'!A4:F4",
    );
    expect(rowUpdate?.body).toEqual({
      values: [
        ["2026-12-02", "Diperbaiki", 250000, "", "=E3+C4-D4", testId("edit-id")],
      ],
    });

    const balanceUpdate = harness.fake.calls.find(
      (call) => call.method === "PUT" && call.range === "'KAS RT'!E4:E5",
    );
    expect(balanceUpdate?.body).toEqual({
      values: [["=E3+C4-D4"], ["=E4+C5-D5"]],
    });

    const audit = auditRows(harness.fake);
    // One AUDIT row per changed field: name and amount.
    expect(audit).toHaveLength(2);
    expect(audit.every((row) => row[4] === "edit")).toBe(true);
    const fields = audit.map((row) => row[5]);
    expect(fields).toEqual(["Nama Kegiatan", "Pemasukan"]);
    expect(audit[0][6]).toBe("Awal");
    expect(audit[0][7]).toBe("Diperbaiki");
    expect(audit[1][6]).toBe("Rp 100.000");
    expect(audit[1][7]).toBe("Rp 250.000");
  });

  it("refuses an edit that would break verification", async () => {
    const harness = withKasRtRows([
      ["02/12/2026", "Awal", 100000, 0, 12533800, testId("edit-id")],
    ]);
    harness.fake.verificationOverride = 1;

    await expect(
      updateTransaction(harness.deps, ACTOR, {
        id: testId("edit-id"),
        bookId: BOOK_RT,
        type: "in",
        date: "2026-12-02",
        description: "Diperbaiki",
        amount: 250000,
      }),
    ).rejects.toBeInstanceOf(VerificationError);

    const audit = auditRows(harness.fake);
    expect(audit).toHaveLength(1);
    expect(audit[0][4]).toBe("failure");
  });
});

describe("deleteTransaction", () => {
  it("deletes only the last row of the book and audits it", async () => {
    const harness = withKasRtRows([
      ["02/12/2026", "Terakhir", 1000, 0, 12434800, testId("last-id")],
    ]);

    const result = await deleteTransaction(harness.deps, ACTOR, {
      id: testId("last-id"),
      bookId: BOOK_RT,
    });

    expect(result.deleted).toEqual([testId("last-id")]);
    const batch = harness.fake.calls.find((call) => call.method === "POST" && call.path.endsWith(":batchUpdate"));
    expect(batch?.body).toEqual({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId: 10,
              dimension: "ROWS",
              startIndex: 3,
              endIndex: 4,
            },
          },
        },
      ],
    });
    const audit = auditRows(harness.fake);
    expect(audit).toHaveLength(1);
    expect(audit[0][4]).toBe("delete");
  });

  it("refuses to delete a row that is not the last", async () => {
    const harness = withKasRtRows([
      ["02/12/2026", "Lama", 1000, 0, 12434800, testId("old-id")],
      ["03/12/2026", "Baru", 1000, 0, 12435800, testId("new-id")],
    ]);

    await expect(
      deleteTransaction(harness.deps, ACTOR, { id: testId("old-id"), bookId: BOOK_RT }),
    ).rejects.toBeInstanceOf(DeleteNotAllowedError);

    expect(
      harness.fake.calls.some((call) => call.path.endsWith(":batchUpdate")),
    ).toBe(false);
  });
});

describe("legacy rows without an ID", () => {
  it("cannot be edited or deleted through the app", async () => {
    const harness = createHarness();

    await expect(
      updateTransaction(harness.deps, ACTOR, {
        id: "",
        bookId: BOOK_RT,
        type: "in",
        date: "2026-12-02",
        description: "Coba edit baris lama",
        amount: 1000,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      deleteTransaction(harness.deps, ACTOR, { id: "", bookId: BOOK_RT }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

describe("read cache", () => {
  it("serves a repeated read from cache and drops it after a write", async () => {
    const harness = createHarness();

    await createTransaction(harness.deps, ACTOR, {
      id: crypto.randomUUID(),
      bookId: BOOK_RT,
      type: "in",
      date: "2026-12-02",
      description: "Pertama",
      amount: 1000,
    });
    const readsAfterWrite = harness.fake.calls.filter(
      (call) => call.method === "GET" && call.range === "'KAS RT'!A2:F",
    ).length;

    await createTransaction(harness.deps, ACTOR, {
      id: crypto.randomUUID(),
      bookId: BOOK_RT,
      type: "in",
      date: "2026-12-02",
      description: "Kedua",
      amount: 1000,
    });
    const readsAfterSecond = harness.fake.calls.filter(
      (call) => call.method === "GET" && call.range === "'KAS RT'!A2:F",
    ).length;

    // The second save must not reuse the pre-write cache.
    expect(readsAfterSecond).toBe(readsAfterWrite + 1);
  });
});

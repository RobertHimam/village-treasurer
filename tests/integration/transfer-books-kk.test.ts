import { describe, expect, it } from "vitest";
import { DeleteNotAllowedError, ValidationError, VerificationError } from "@/lib/server/errors";
import {
  createTransfer,
  deleteTransaction,
  listBooks,
  createBook,
  updateBook,
  deleteBook,
  createHousehold,
  deleteHousehold,
} from "@/lib/sheets/service";
import { FakeSpreadsheet } from "../helpers/fake-sheets";
import {
  ACTOR,
  BOOK_17,
  BOOK_DANSOS,
  BOOK_RT,
  auditRows,
  createHarness,
  seedSpreadsheet,
  testId,
} from "../helpers/sheets-fixture";

function appends(harness: ReturnType<typeof createHarness>, tab: string) {
  return harness.fake.calls.filter(
    (call) => call.method === "POST" && call.range === `'${tab}'!A1`,
  );
}

describe("createTransfer", () => {
  it("writes a linked pair of rows in one locked operation", async () => {
    const harness = createHarness();
    const outId = crypto.randomUUID();
    const inId = crypto.randomUUID();

    const result = await createTransfer(harness.deps, ACTOR, {
      outId,
      inId,
      sourceBookId: BOOK_RT,
      destinationBookId: BOOK_DANSOS,
      date: "2026-12-02",
      description: "Pinjaman DANSOS",
      amount: 500000,
    });

    expect(result).toMatchObject({
      outId,
      inId,
      sourceBalance: 11933800,
      destinationBalance: 11068000,
    });

    expect(appends(harness, "KAS RT")).toHaveLength(1);
    expect(appends(harness, "KAS DANSOS")).toHaveLength(1);
    expect(appends(harness, "KAS RT")[0].body).toEqual({
      values: [
        [
          "2026-12-02",
          "Transfer ke Kas DANSOS: Pinjaman DANSOS",
          "",
          500000,
          "=E3+C4-D4",
          outId,
        ],
      ],
    });
    expect(appends(harness, "KAS DANSOS")[0].body).toEqual({
      values: [
        [
          "2026-12-02",
          "Transfer dari Kas RT: Pinjaman DANSOS",
          500000,
          "",
          "=E2+C3-D3",
          inId,
        ],
      ],
    });

    const pairRow = auditRows(harness.fake).find(
      (row) => row[2] === "transfer" && row[5] === "pasangan",
    );
    expect(pairRow).toBeDefined();
    const pair = JSON.parse(pairRow![7]);
    expect(pair.keluar).toEqual({ id: outId, tab: "KAS RT", bookId: BOOK_RT });
    expect(pair.masuk).toEqual({
      id: inId,
      tab: "KAS DANSOS",
      bookId: BOOK_DANSOS,
    });
    expect(pair.nominal).toBe(500000);
  });

  it("asks for confirmation instead of writing when the amount exceeds the source balance", async () => {
    const harness = createHarness();

    const result = await createTransfer(harness.deps, ACTOR, {
      outId: crypto.randomUUID(),
      inId: crypto.randomUUID(),
      sourceBookId: BOOK_RT,
      destinationBookId: BOOK_DANSOS,
      date: "2026-12-02",
      description: "Terlalu besar",
      amount: 20000000,
    });

    expect(result).toMatchObject({ needsConfirmation: true });
    expect(appends(harness, "KAS RT")).toHaveLength(0);
    expect(appends(harness, "KAS DANSOS")).toHaveLength(0);
    expect(auditRows(harness.fake)).toHaveLength(0);
  });

  it("writes the transfer when forced after confirmation", async () => {
    const harness = createHarness();

    const result = await createTransfer(
      harness.deps,
      ACTOR,
      {
        outId: crypto.randomUUID(),
        inId: crypto.randomUUID(),
        sourceBookId: BOOK_RT,
        destinationBookId: BOOK_DANSOS,
        date: "2026-12-02",
        description: "Dipaksa",
        amount: 20000000,
      },
      { force: true },
    );

    expect(result).toMatchObject({ sourceBalance: -7566200 });
    expect(appends(harness, "KAS RT")).toHaveLength(1);
  });

  it("rejects a transfer to the same book", async () => {
    const harness = createHarness();
    await expect(
      createTransfer(harness.deps, ACTOR, {
        outId: crypto.randomUUID(),
        inId: crypto.randomUUID(),
        sourceBookId: BOOK_RT,
        destinationBookId: BOOK_RT,
        date: "2026-12-02",
        description: "Salah",
        amount: 1000,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("records a failure and writes nothing extra when verification fails", async () => {
    const harness = createHarness();
    harness.fake.verificationOverride = 1;

    await expect(
      createTransfer(harness.deps, ACTOR, {
        outId: crypto.randomUUID(),
        inId: crypto.randomUUID(),
        sourceBookId: BOOK_RT,
        destinationBookId: BOOK_DANSOS,
        date: "2026-12-02",
        description: "Gagal verifikasi",
        amount: 1000,
      }),
    ).rejects.toBeInstanceOf(VerificationError);

    const audit = auditRows(harness.fake);
    // Pairing marker first, then the verification failure.
    expect(audit).toHaveLength(2);
    expect(audit[0][4]).toBe("transfer_pending");
    expect(audit[1][2]).toBe("transfer");
    expect(audit[1][4]).toBe("failure");
  });
});

describe("delete transfer pair", () => {
  it("deletes both sides in one batchUpdate", async () => {
    const harness = createHarness();
    const outId = crypto.randomUUID();
    const inId = crypto.randomUUID();
    await createTransfer(harness.deps, ACTOR, {
      outId,
      inId,
      sourceBookId: BOOK_RT,
      destinationBookId: BOOK_DANSOS,
      date: "2026-12-02",
      description: "Akan dihapus",
      amount: 1000,
    });

    const result = await deleteTransaction(harness.deps, ACTOR, {
      id: outId,
      bookId: BOOK_RT,
    });

    expect(result.deleted.sort()).toEqual([outId, inId].sort());
    const batch = harness.fake.calls.filter((call) =>
      call.path.endsWith(":batchUpdate"),
    );
    const deleteCall = batch.at(-1);
    const requests = (
      deleteCall?.body as {
        requests: Array<{
          deleteDimension: {
            range: { sheetId: number; startIndex: number; endIndex: number };
          };
        }>;
      }
    ).requests;
    expect(requests).toHaveLength(2);
    expect(requests[0].deleteDimension.range).toMatchObject({
      sheetId: 10,
      startIndex: 3,
      endIndex: 4,
    });
    expect(requests[1].deleteDimension.range).toMatchObject({
      sheetId: 11,
      startIndex: 2,
      endIndex: 3,
    });

    expect(
      auditRows(harness.fake).some(
        (row) => row[2] === "transfer" && row[4] === "delete",
      ),
    ).toBe(true);
  });

  it("refuses when one side is no longer the last row", async () => {
    const seed = seedSpreadsheet();
    const harness = createHarness(new FakeSpreadsheet(seed));
    const outId = crypto.randomUUID();
    const inId = crypto.randomUUID();
    await createTransfer(harness.deps, ACTOR, {
      outId,
      inId,
      sourceBookId: BOOK_RT,
      destinationBookId: BOOK_DANSOS,
      date: "2026-12-02",
      description: "Transfer",
      amount: 1000,
    });
    // A later row in the destination book makes the pair non-deletable.
    harness.fake.sheets
      .get("KAS DANSOS")!
      .rows.push(["03/12/2026", "Setelahnya", 0, 1000, 10568000, testId("later-id")]);

    await expect(
      deleteTransaction(harness.deps, ACTOR, { id: inId, bookId: BOOK_DANSOS }),
    ).rejects.toBeInstanceOf(DeleteNotAllowedError);
  });
});

describe("books", () => {
  it("creates a book with its sheet tab and header row", async () => {
    const harness = createHarness();
    const book = await createBook(harness.deps, ACTOR, {
      name: "Kas Pendidikan",
      description: "Beasiswa warga",
    });

    expect(book.tab).toBe("KAS PENDIDIKAN");
    const sheet = harness.fake.sheets.get("KAS PENDIDIKAN");
    expect(sheet).toBeDefined();
    expect(sheet!.rows[0]).toEqual([
      "Tanggal",
      "Nama Kegiatan",
      "Pemasukan",
      "Pengeluaran",
      "Saldo",
      "ID",
    ]);
    expect((await listBooks(harness.deps)).map((item) => item.name)).toContain(
      "Kas Pendidikan",
    );
  });

  it("sanitizes characters that sheet tab names cannot contain", async () => {
    const harness = createHarness();
    const book = await createBook(harness.deps, ACTOR, {
      name: "Kas 17/8: hadiah",
    });
    expect(book.tab).toBe("KAS 17-8- HADIAH");
    expect(harness.fake.sheets.has(book.tab)).toBe(true);
  });

  it("rejects a tab that another book already uses", async () => {
    const harness = createHarness();
    await expect(
      createBook(harness.deps, ACTOR, { name: "Duplikat", tab: "KAS RT" }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("updates a book and can deactivate it", async () => {
    const harness = createHarness();
    const updated = await updateBook(harness.deps, ACTOR, BOOK_17, {
      name: "Kas 17-an",
      description: "Kegiatan Agustus",
      active: false,
    });
    expect(updated.active).toBe(false);
    const books = await listBooks(harness.deps);
    expect(books.find((book) => book.id === BOOK_17)?.active).toBe(false);
  });

  it("refuses to delete a book that already has transactions", async () => {
    const harness = createHarness();
    await expect(
      deleteBook(harness.deps, ACTOR, BOOK_RT),
    ).rejects.toBeInstanceOf(DeleteNotAllowedError);
  });

  it("deletes an empty book row", async () => {
    const harness = createHarness();
    const book = await createBook(harness.deps, ACTOR, { name: "Kas Sementara" });
    await deleteBook(harness.deps, ACTOR, book.id);
    expect((await listBooks(harness.deps)).some((item) => item.id === book.id)).toBe(
      false,
    );
  });
});

describe("households (KK)", () => {
  it("creates a KK and rejects a duplicate house number", async () => {
    const harness = createHarness();
    await createHousehold(harness.deps, ACTOR, {
      houseNo: "Blok A No. 1",
      headName: "Budi",
      joinedOn: "2026-01-01",
    });
    await expect(
      createHousehold(harness.deps, ACTOR, {
        houseNo: "blok a no. 1",
        headName: "Siti",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("refuses to delete a KK that already has a payment", async () => {
    const harness = createHarness();
    const kk = await createHousehold(harness.deps, ACTOR, {
      houseNo: "Blok B No. 2",
      headName: "Siti",
    });
    harness.fake.sheets.get("IURAN")!.rows.push([
      "iur-1",
      "KT-202612-0001",
      kk.id,
      "02/12/2026",
      2026,
      12,
      65000,
      "tarif-1",
      ACTOR.email,
    ]);

    await expect(
      deleteHousehold(harness.deps, ACTOR, kk.id),
    ).rejects.toBeInstanceOf(DeleteNotAllowedError);
  });

  it("deletes a KK without payments", async () => {
    const harness = createHarness();
    const kk = await createHousehold(harness.deps, ACTOR, {
      houseNo: "Blok C No. 3",
      headName: "Andi",
    });
    await deleteHousehold(harness.deps, ACTOR, kk.id);
    const audit = auditRows(harness.fake);
    expect(audit.at(-1)?.[2]).toBe("kk");
    expect(audit.at(-1)?.[4]).toBe("delete");
  });
});

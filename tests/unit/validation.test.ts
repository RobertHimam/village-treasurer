import { describe, expect, it } from "vitest";
import {
  validateBookInput,
  validateHouseholdInput,
  validateTransactionDraft,
  validateTransferDraft,
} from "@/lib/domain/validation";
import type { Book, Household, TransactionDraft } from "@/lib/domain/types";

const TODAY = "2026-12-02";

const book: Book = {
  id: "b1",
  name: "Kas RT",
  tab: "KAS RT",
  description: "",
  active: true,
};

const inactiveBook: Book = { ...book, id: "b2", active: false };

const baseDraft: TransactionDraft = {
  id: "t1",
  bookId: "b1",
  type: "in",
  date: TODAY,
  description: "Iuran bulanan",
  amount: 65000,
};

describe("validateTransactionDraft", () => {
  it("accepts a valid transaction", () => {
    expect(validateTransactionDraft(baseDraft, { today: TODAY, book })).toEqual(
      {},
    );
  });

  it("rejects a future date but allows today", () => {
    expect(
      validateTransactionDraft(
        { ...baseDraft, date: "2026-12-03" },
        { today: TODAY, book },
      ).date,
    ).toMatch(/tidak boleh melebihi hari ini/);
    expect(
      validateTransactionDraft({ ...baseDraft, date: TODAY }, { today: TODAY, book })
        .date,
    ).toBeUndefined();
  });

  it("rejects an invalid or empty date", () => {
    expect(
      validateTransactionDraft({ ...baseDraft, date: "2026-02-30" }, { today: TODAY, book })
        .date,
    ).toMatch(/tidak valid/);
    expect(
      validateTransactionDraft({ ...baseDraft, date: "" }, { today: TODAY, book }).date,
    ).toMatch(/wajib/);
  });

  it("requires a description of 1..200 characters", () => {
    expect(
      validateTransactionDraft({ ...baseDraft, description: "   " }, { today: TODAY, book })
        .description,
    ).toMatch(/wajib/);
    expect(
      validateTransactionDraft(
        { ...baseDraft, description: "x".repeat(201) },
        { today: TODAY, book },
      ).description,
    ).toMatch(/maksimal 200/);
    expect(
      validateTransactionDraft(
        { ...baseDraft, description: "x".repeat(200) },
        { today: TODAY, book },
      ).description,
    ).toBeUndefined();
  });

  it("requires a whole rupiah amount greater than zero", () => {
    for (const amount of [0, -1000, 1000.5, Number.NaN]) {
      expect(
        validateTransactionDraft({ ...baseDraft, amount }, { today: TODAY, book }).amount,
      ).toBeDefined();
    }
  });

  it("rejects an inactive or unknown book", () => {
    expect(
      validateTransactionDraft(
        { ...baseDraft, bookId: "b2" },
        { today: TODAY, book: inactiveBook },
      ).bookId,
    ).toMatch(/tidak aktif/);
    expect(
      validateTransactionDraft(
        { ...baseDraft, bookId: "missing" },
        { today: TODAY, book: null },
      ).bookId,
    ).toMatch(/tidak ditemukan/);
  });

  it("rejects an unknown transaction type instead of defaulting to masuk", () => {
    for (const type of ["transfer", "", "IN", "keluar"] as never[]) {
      expect(
        validateTransactionDraft(
          { ...baseDraft, type },
          { today: TODAY, book },
        ).type,
        String(type),
      ).toMatch(/masuk atau keluar/);
    }
  });
});

describe("validateTransferDraft", () => {
  const destination: Book = {
    id: "b3",
    name: "Kas DANSOS",
    tab: "KAS DANSOS",
    description: "",
    active: true,
  };
  const transfer = {
    outId: "o1",
    inId: "i1",
    sourceBookId: "b1",
    destinationBookId: "b3",
    date: TODAY,
    description: "Pindah dana",
    amount: 100000,
  };

  it("accepts a valid transfer", () => {
    const result = validateTransferDraft(transfer, {
      today: TODAY,
      source: book,
      destination,
      sourceBalance: 500000,
    });
    expect(result.errors).toEqual({});
    expect(result.warning).toBeUndefined();
  });

  it("rejects the same source and destination", () => {
    const result = validateTransferDraft(
      { ...transfer, destinationBookId: "b1" },
      { today: TODAY, source: book, destination: book, sourceBalance: 500000 },
    );
    expect(result.errors.destinationBookId).toMatch(/berbeda/);
  });

  it("warns instead of failing when the amount exceeds the source balance", () => {
    const result = validateTransferDraft(
      { ...transfer, amount: 600000 },
      { today: TODAY, source: book, destination, sourceBalance: 500000 },
    );
    expect(result.errors).toEqual({});
    expect(result.warning).toMatch(/melebihi saldo sumber/);
  });

  it("rejects an inactive destination book", () => {
    const result = validateTransferDraft(transfer, {
      today: TODAY,
      source: book,
      destination: { ...destination, active: false },
      sourceBalance: 500000,
    });
    expect(result.errors.destinationBookId).toMatch(/tidak aktif/);
  });
});

describe("validateBookInput", () => {
  const rules = (existingTabs: string[] = [], currentTab?: string) => ({
    existingTabs,
    reservedTabs: [
      "KAS RT",
      "KAS DANSOS",
      "KAS 17 AGUSTUS",
      "BUKU",
      "KK",
      "AUDIT",
      "IURAN",
      "TARIF",
      "BEBAN",
      "BEBAN_BULAN",
      "PENGATURAN",
      "REKAP_LEGACY",
    ],
    currentTab,
  });

  it("rejects a tab already used by another book", () => {
    const errors = validateBookInput(
      { name: "Kas Baru", tab: "kas pendidikan", description: "" },
      rules(["KAS PENDIDIKAN"]),
    );
    expect(errors.tab).toMatch(/sudah dipakai/);
  });

  it("rejects a tab name that belongs to a system tab (S1)", () => {
    for (const tab of ["audit", "KK", "buku", "KAS RT", "IURAN"]) {
      const errors = validateBookInput(
        { name: "Buku Baru", tab, description: "" },
        rules(),
      );
      expect(errors.tab, tab).toMatch(/data sistem/);
    }
  });

  it("allows keeping the current tab", () => {
    const errors = validateBookInput(
      { name: "Kas RT", tab: "KAS RT", description: "" },
      rules(["KAS RT"], "KAS RT"),
    );
    expect(errors).toEqual({});
  });

  it("rejects a tab name that starts with a formula character", () => {
    for (const tab of ["=KAS", "+KAS", "-KAS", "@KAS"]) {
      const errors = validateBookInput(
        { name: "Buku Baru", tab, description: "" },
        rules(),
      );
      expect(errors.tab, tab).toMatch(/tidak boleh diawali/);
    }
  });

  it("requires a name", () => {
    expect(
      validateBookInput({ name: " ", tab: "KAS X", description: "" }, rules())
        .name,
    ).toMatch(/wajib/);
  });
});

describe("validateHouseholdInput", () => {
  const existing: Household[] = [
    {
      id: "k1",
      houseNo: "Blok A No. 1",
      headName: "Budi",
      active: true,
      joinedOn: "2026-01-01",
    },
  ];

  it("rejects a duplicate house number regardless of case", () => {
    const errors = validateHouseholdInput(
      {
        houseNo: "blok a no. 1",
        headName: "Siti",
        active: true,
        joinedOn: "2026-02-01",
      },
      existing,
      undefined,
      TODAY,
    );
    expect(errors.houseNo).toMatch(/sudah terdaftar/);
  });

  it("allows the current household to keep its number", () => {
    const errors = validateHouseholdInput(
      {
        houseNo: "Blok A No. 1",
        headName: "Budi Santoso",
        active: true,
        joinedOn: "2026-01-01",
      },
      existing,
      "k1",
      TODAY,
    );
    expect(errors).toEqual({});
  });

  it("rejects a future start date", () => {
    const errors = validateHouseholdInput(
      {
        houseNo: "Blok B No. 2",
        headName: "Siti",
        active: true,
        joinedOn: "2026-12-03",
      },
      existing,
      undefined,
      TODAY,
    );
    expect(errors.joinedOn).toMatch(/tidak boleh melebihi/);
  });
});

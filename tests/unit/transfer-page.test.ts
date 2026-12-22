import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listBooks: vi.fn(),
  getTransferStatuses: vi.fn(),
  readLedger: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/transfer",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/server/auth", () => ({
  requireUser: vi.fn(async () => ({
    id: "u-bendahara",
    email: "bendahara@test.local",
    role: "bendahara",
  })),
}));

vi.mock("@/lib/server/demo", () => ({ isDemoMode: () => true }));
vi.mock("@/lib/server/env", () => ({ isGoogleConfigured: () => false }));

vi.mock("@/lib/server/sheets", () => ({
  getSheetServiceDeps: () => ({
    ledgers: { read: mocks.readLedger },
  }),
}));

vi.mock("@/lib/sheets/service", () => ({
  listBooks: mocks.listBooks,
  getTransferStatuses: mocks.getTransferStatuses,
}));

const RT_BOOK = {
  id: "b-rt",
  name: "Kas RT",
  tab: "KAS RT",
  description: "",
  active: true,
};
const SEVENTEEN_BOOK = {
  id: "b-17",
  name: "Kas 17-an",
  tab: "KAS 17 AGUSTUS",
  description: "",
  active: false,
};
const OUT_ROW = {
  id: "out-1",
  rowNumber: 10,
  date: "2026-12-20",
  description: "Transfer ke Kas 17-an: Uji nonaktif",
  amountIn: 0,
  amountOut: 1_000,
  balance: 100_000,
};
const IN_ROW = {
  id: "in-1",
  rowNumber: 4,
  date: "2026-12-20",
  description: "Transfer dari Kas RT: Uji nonaktif",
  amountIn: 1_000,
  amountOut: 0,
  balance: 5_000,
};

beforeEach(() => {
  mocks.listBooks.mockReset();
  mocks.getTransferStatuses.mockReset();
  mocks.readLedger.mockReset();
});

describe("Transfer page inactive book and loadError branches", () => {
  it("keeps a complete transfer complete when its other side is in an inactive book", async () => {
    mocks.listBooks.mockResolvedValue([RT_BOOK, SEVENTEEN_BOOK]);
    mocks.readLedger.mockImplementation(async (tab: string) => ({
      rows: tab === "KAS RT" ? [OUT_ROW] : [IN_ROW],
      broken: null,
    }));
    mocks.getTransferStatuses.mockResolvedValue(
      new Map([
        ["out-1", { groupId: "g1", otherBookName: "Kas 17-an", deletable: true, complete: true }],
        ["in-1", { groupId: "g1", otherBookName: "Kas RT", deletable: true, complete: true }],
      ]),
    );

    const { default: TransferPage } = await import("@/app/(app)/transfer/page");
    const html = renderToStaticMarkup(await TransferPage());

    expect(html).toContain("Uji nonaktif");
    expect(html).toContain("Keluar · Kas RT");
    expect(html).toContain("Masuk · Kas 17-an");
    expect(html).toContain("2 baris");
    expect(html).not.toContain("Transfer belum lengkap");
    expect(html).not.toContain("1 dari 2 baris");
    expect(html).not.toContain("Pasangannya tidak ada");
  });

  it("shows an honest error instead of incomplete groups when AUDIT status fails", async () => {
    mocks.listBooks.mockResolvedValue([RT_BOOK, SEVENTEEN_BOOK]);
    mocks.readLedger.mockImplementation(async (tab: string) => ({
      rows: tab === "KAS RT" ? [OUT_ROW] : [IN_ROW],
      broken: null,
    }));
    mocks.getTransferStatuses.mockRejectedValue(new Error("AUDIT gagal dibaca"));

    const { default: TransferPage } = await import("@/app/(app)/transfer/page");
    const html = renderToStaticMarkup(await TransferPage());

    expect(html).toContain("Gagal membaca data");
    expect(html).toContain("Data transfer belum dapat ditampilkan");
    expect(html).not.toContain("Belum ada transfer");
    expect(html).not.toContain("Transfer belum lengkap");
    expect(html).not.toContain("1 dari 2 baris");
    expect(html).not.toContain("Pasangannya tidak ada");
    expect(html).not.toContain("/transfer?aksi=baru");
  });

  it("does not show the empty state together with an error when books fail", async () => {
    mocks.listBooks.mockRejectedValue(new Error("Sheets gagal dibaca"));

    const { default: TransferPage } = await import("@/app/(app)/transfer/page");
    const html = renderToStaticMarkup(await TransferPage());

    expect(html).toContain("Gagal membaca data");
    expect(html).toContain("Data transfer belum dapat ditampilkan");
    expect(html).not.toContain("Belum ada transfer");
    expect(html).not.toContain("Transfer belum lengkap");
  });
});

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/iuran",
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
    households: { list: vi.fn(async () => []) },
    settings: { get: vi.fn(async () => null) },
  }),
}));

vi.mock("@/lib/sheets/service", () => ({
  listRates: vi.fn(async () => {
    throw new Error("Sheets sedang tidak bisa dihubungi");
  }),
  listDuesRows: vi.fn(async () => []),
  listPendingDues: vi.fn(async () => []),
  listReceipts: vi.fn(async () => []),
  getArrears: vi.fn(async () => ({ entries: [], matrix: [], missingRates: [] })),
}));

describe("Iuran loadError branch", () => {
  it("shows an honest error state instead of zero KPIs or a missing-rate card", async () => {
    const { default: IuranPage } = await import("@/app/(app)/iuran/page");
    const element = await IuranPage({ searchParams: Promise.resolve({}) });
    const html = renderToStaticMarkup(element);

    expect(html).toContain("Gagal membaca data");
    expect(html).toContain("Data iuran belum dapat ditampilkan");
    // No fake tariff prompt (TARIF is append-only, so "Atur tarif" is risky).
    expect(html).not.toContain("Belum ada tarif untuk");
    expect(html).not.toContain("Atur tarif");
    expect(html).not.toContain("Tambahkan tarif dulu");
    // No fake zero KPIs or recap link.
    expect(html).not.toContain("Terkumpul bulan ini");
    expect(html).not.toContain("KK menunggak");
    expect(html).not.toContain("Rekap Desember: belum ada tarif");
    expect(html).not.toContain("0,0%");
    expect(html).not.toContain("Belum ada kuitansi");
    expect(html).not.toContain("/iuran?aksi=baru");
  });
});

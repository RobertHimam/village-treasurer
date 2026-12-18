import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TransactionForm } from "@/components/transactions/transaction-form";
import type { Book } from "@/lib/domain/types";

const root = process.cwd();
const read = (relative: string) =>
  readFileSync(path.join(root, relative), "utf8");

describe("transaction form is bound to the selected book (Nanami #1)", () => {
  const page = read("app/(app)/transaksi/page.tsx");
  const form = read("components/transactions/transaction-form.tsx");

  it("keys the form by book id so it remounts when the chip changes", () => {
    expect(page).toMatch(/<TransactionForm\s+key=\{selected\.id\}/);
  });

  it("sends the book id as a hidden field, not a stale select default", () => {
    expect(form).toMatch(
      /<input type="hidden" name="bookId" value=\{book\.id\} \/>/,
    );
    expect(form).not.toMatch(/name="bookId"[\s\S]{0,200}<option/);
  });

  it("renders the selected book id into the form", () => {
    const book: Book = {
      id: "buku-terpilih",
      name: "Kas RT",
      tab: "KAS RT",
      description: "",
      active: true,
    };
    const html = renderToStaticMarkup(
      createElement(TransactionForm, { book, today: "2026-12-02" }),
    );
    expect(html).toContain('name="bookId" value="buku-terpilih"');
    expect(html).not.toContain("<select");
  });
});

describe("phone layout and transfer guidance", () => {
  it("renders a card list for small screens and a table for larger ones", () => {
    const list = read("components/transactions/transaction-list.tsx");
    expect(list).toContain("sm:hidden");
    expect(list).toContain("hidden sm:block");
  });

  it("shows the source balance next to the source book", () => {
    const transfer = read("components/transfers/transfer-form.tsx");
    expect(transfer).toContain("Saldo sumber saat ini");
    expect(transfer).toContain("book.id !== sourceId");
  });

  it("has Indonesian loading and error states", () => {
    expect(read("app/(app)/loading.tsx")).toContain("Memuat data");
    expect(read("app/(app)/error.tsx")).toContain("Halaman gagal dimuat");
  });
});

describe("final review items", () => {
  it("sends HSTS for one year without preload (N3)", () => {
    const config = read("next.config.ts");
    expect(config).toContain('"Strict-Transport-Security"');
    expect(config).toContain("max-age=31536000");
    expect(config).not.toContain("preload");
  });

  it("labels a half-written transfer and tells the user to remove it", () => {
    const list = read("components/transactions/transaction-list.tsx");
    expect(list).toContain("Transfer belum lengkap");
    expect(list).toContain("Hapus baris ini untuk membersihkannya");
  });

  it("maps page load errors instead of printing the raw message (N2)", () => {
    const pages = [
      "app/(app)/transaksi/page.tsx",
      "app/(app)/buku/page.tsx",
      "app/(app)/kk/page.tsx",
      "app/(app)/transfer/page.tsx",
      "app/(app)/tarif/page.tsx",
      "app/(app)/iuran/page.tsx",
      "app/(app)/iuran/[kuitansi]/page.tsx",
      "app/(app)/tunggakan/page.tsx",
    ];
    for (const page of pages) {
      const text = read(page);
      expect(text, page).toContain("toPageError(error)");
      expect(text, page).not.toMatch(/error instanceof Error\s*\?\s*error\.message/);
      expect(text, page).not.toContain("loadError}");
    }
  });
});

describe("local demo mode", () => {
  it("shows the demo banner only while demo mode is on", () => {
    const layout = read("app/(app)/layout.tsx");
    expect(layout).toContain("isDemoMode()");
    expect(layout).toContain("<DemoBanner role={user.role} />");

    const banner = read("components/demo-banner.tsx");
    const flat = banner.replace(/\s+/g, " ");
    expect(flat).toContain("Mode demo");
    expect(flat).toContain(
      "data hanya di memori dan hilang saat server dimatikan",
    );
    expect(banner).toContain("Ketua RT");
  });

  it("lets every app page run without Google credentials in demo mode", () => {
    for (const page of [
      "app/(app)/transaksi/page.tsx",
      "app/(app)/buku/page.tsx",
      "app/(app)/kk/page.tsx",
      "app/(app)/transfer/page.tsx",
      "app/(app)/tarif/page.tsx",
      "app/(app)/iuran/page.tsx",
      "app/(app)/iuran/[kuitansi]/page.tsx",
      "app/(app)/tunggakan/page.tsx",
    ]) {
      expect(read(page), page).toContain("isDemoMode()");
    }
  });
});

describe("UI copy avoids developer terms (Nanami #16)", () => {
  it("does not mention ADR, env variable names, or spreadsheet formulas", () => {
    const files = [
      "app/(app)/buku/page.tsx",
      "app/(app)/transaksi/page.tsx",
      "app/(app)/transfer/page.tsx",
      "app/(app)/tarif/page.tsx",
      "app/(app)/iuran/page.tsx",
      "app/(app)/iuran/[kuitansi]/page.tsx",
      "app/(app)/tunggakan/page.tsx",
      "components/setup-notice.tsx",
      "app/login/page.tsx",
    ];
    for (const file of files) {
      const text = read(file);
      expect(text, file).not.toMatch(/ADR 00\d\d/);
      expect(text, file).not.toMatch(/NEXT_PUBLIC_|SUPABASE_SERVICE_ROLE/);
      expect(text, file).not.toMatch(/USER_ENTERED/);
    }
  });
});

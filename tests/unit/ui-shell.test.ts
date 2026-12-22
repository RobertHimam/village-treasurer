import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (relative: string) =>
  readFileSync(path.join(root, relative), "utf8");

const PAGES = [
  "app/(app)/page.tsx",
  "app/(app)/transaksi/page.tsx",
  "app/(app)/transfer/page.tsx",
  "app/(app)/buku/page.tsx",
  "app/(app)/iuran/page.tsx",
  "app/(app)/tarif/page.tsx",
  "app/(app)/kk/page.tsx",
  "app/(app)/tunggakan/page.tsx",
];

describe("app shell (ADR 0018)", () => {
  const layout = read("app/(app)/layout.tsx");

  it("has a 240px sidebar from 1024px and a mobile drawer", () => {
    expect(layout).toContain("w-60");
    expect(layout).toContain("lg:flex");
    expect(layout).toContain("<MobileNav");
    expect(layout).toContain("<SidebarFooter");
  });

  it("groups the navigation and shows the active item with a left bar", () => {
    const nav = read("components/shell/navigation.tsx");
    for (const group of ["Ringkasan", "Kas", "Iuran", "Data"]) {
      expect(nav, group).toContain(`label: "${group}"`);
    }
    expect(nav).toContain('href: "/transaksi"');
    expect(nav).toContain('href: "/iuran"');
    const sidebar = read("components/shell/sidebar-nav.tsx");
    expect(sidebar).toContain("bg-blue-soft");
    expect(sidebar).toContain("text-blue");
    expect(sidebar).not.toContain("border-l-primary");
  });

  it("no longer renders the old horizontal tab bar", () => {
    expect(() => read("components/app-nav.tsx")).toThrow();
    expect(layout).not.toContain("AppNav");
  });

  it("names the dashboard Ringkasan in the sidebar, matching the page title", () => {
    const nav = read("components/shell/navigation.tsx");
    expect(nav).toContain('label: "Ringkasan"');
    expect(nav).not.toContain('label: "Dashboard"');
    expect(read("app/(app)/page.tsx")).toContain("title=\"Ringkasan\"");
  });

  it("keeps every touch target at least 44px tall", () => {
    const segmented = read("components/shell/segmented.tsx");
    expect(segmented).toContain("min-h-11");
    expect(segmented).not.toContain("min-h-9");

    expect(read("components/shell/write-panel.tsx")).not.toContain("size-6");

    for (const row of [
      "components/books/book-row.tsx",
      "components/households/household-row.tsx",
    ]) {
      const text = read(row);
      expect(text, row).toContain("min-h-11 min-w-11");
      expect(text, row).not.toContain('size="sm"');
    }
  });

  it("gives the mobile drawer the same focus management as the sheet", () => {
    const mobile = read("components/shell/mobile-nav.tsx");
    expect(mobile).toContain("@radix-ui/react-dialog");
    expect(mobile).toContain("Dialog.Title");
    expect(mobile).toContain("Dialog.Close");
  });

  it("keeps the demo banner above the shell", () => {
    expect(layout).toContain("<DemoBanner role={user.role} />");
    expect(layout.indexOf("<DemoBanner")).toBeLessThan(
      layout.indexOf("<aside"),
    );
  });
});

describe("page pattern: header, one action, list as content", () => {
  for (const page of PAGES) {
    it(`${page} uses PageHeader and preserves toPageError/isDemoMode`, () => {
      const text = read(page);
      expect(text, page).toContain("<PageHeader");
      expect(text, page).toContain("toPageError(error)");
      expect(text, page).toContain("isDemoMode()");
    });
  }

  it("only a Bendahara gets the primary action", () => {
    for (const page of [
      "app/(app)/transaksi/page.tsx",
      "app/(app)/iuran/page.tsx",
      "app/(app)/tarif/page.tsx",
      "app/(app)/kk/page.tsx",
      "app/(app)/transfer/page.tsx",
      "app/(app)/buku/page.tsx",
    ]) {
      const text = read(page);
      expect(text, page).toContain('const canWrite = user.role === "bendahara"');
      expect(text, page).toMatch(/actions=\{\s*(canWrite|canTransfer)/);
      // The write trigger itself is behind that guard, never rendered for
      // Ketua RT (not merely disabled).
      expect(text, page).toContain("<WriteTrigger");
    }
  });

  it("the dashboard is / with KPIs, recent rows and arrears", () => {
    const dashboard = read("app/(app)/page.tsx");
    expect(dashboard).toContain("Total saldo");
    expect(dashboard).toContain("Iuran bulan ini");
    expect(dashboard).toContain("KK aktif");
    expect(dashboard).toContain("Transaksi terbaru");
    expect(dashboard).toContain("Saldo per buku");
    expect(dashboard).toContain("Tunggakan teratas");
    expect(dashboard).toContain("Terima iuran");
    // The old redirect from app/page.tsx is gone.
    expect(() => read("app/page.tsx")).toThrow();
  });

  it("tunggakan uses segmented controls for year and view, without a form", () => {
    const page = read("app/(app)/tunggakan/page.tsx");
    expect(page).toContain("Segmented");
    expect(page).toContain('label: "Daftar"');
    expect(page).toContain('label: "Matriks"');
    expect(page).toContain("tampilan=${view}");
    expect(page).not.toContain("<form");
    expect(read("components/dues/arrears-list.tsx")).toContain("Daftar tunggakan");
  });

  it("lists carry a search toolbar and an empty state", () => {
    expect(read("components/transactions/transaction-browser.tsx")).toContain(
      'id="tx-search"',
    );
    expect(read("components/dues/receipt-browser.tsx")).toContain(
      'id="receipt-search"',
    );
    expect(read("components/households/household-browser.tsx")).toContain(
      'id="kk-search"',
    );
    expect(read("components/shell/empty-state.tsx")).toContain("description");
  });

  it("uses phone cards instead of a scrolling table on every list", () => {
    const buku = read("app/(app)/buku/page.tsx");
    expect(buku).toContain("BookCard");
    expect(buku).toContain("sm:hidden");
    expect(buku).toContain("hidden overflow-x-auto sm:block");

    const kk = read("components/households/household-browser.tsx");
    expect(kk).toContain("HouseholdCard");
    expect(kk).toContain("sm:hidden");

    // Read-only lists: stacked rows on phones, table from sm up.
    for (const file of [
      "components/dues/receipt-browser.tsx",
      "components/dues/arrears-list.tsx",
      "app/(app)/page.tsx",
    ]) {
      const text = read(file);
      expect(text, file).toContain("sm:hidden");
      expect(text, file).toContain("hidden overflow-x-auto sm:block");
    }

    // The arrears matrix may scroll, but its header and first column stick.
    const tunggakan = read("app/(app)/tunggakan/page.tsx");
    expect(tunggakan).toContain("sticky top-0");
    expect(tunggakan).toContain("sticky left-0");
  });
});

describe("write sheet (ADR 0018)", () => {
  const sheet = read("components/ui/sheet.tsx");
  const panel = read("components/shell/write-panel.tsx");

  it("is built on Radix Dialog with a title, description and close control", () => {
    expect(sheet).toContain("@radix-ui/react-dialog");
    expect(sheet).toContain("Dialog.Title");
    expect(sheet).toContain("Dialog.Description");
    expect(sheet).toContain("Tutup panel");
    expect(sheet).toContain("max-w-[520px]");
    expect(sheet).toContain("max-h-[92dvh]");
  });

  it("opens from ?aksi=baru and closes after a successful save", () => {
    expect(panel).toContain('searchParams.get("aksi")');
    expect(panel).toContain('deepLink');
    expect(panel).toContain("useWriteSuccess");
    expect(panel).toContain("router.replace");
  });

  it("every create form reports success through the panel", () => {
    for (const form of [
      "components/transactions/transaction-form.tsx",
      "components/transfers/transfer-form.tsx",
      "components/books/book-form.tsx",
      "components/households/household-form.tsx",
      "components/rates/rate-form.tsx",
      "components/dues/dues-payment-form.tsx",
    ]) {
      expect(read(form), form).toContain("useWriteSuccess(state)");
    }
  });
});

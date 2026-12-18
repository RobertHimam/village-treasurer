import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PublicDuesMatrix } from "@/components/public-dues/public-dues-matrix";
import type {
  PublicDuesCellState,
  PublicDuesRow,
} from "@/lib/domain/public-dues";

const root = process.cwd();
const read = (relative: string) =>
  readFileSync(path.join(root, relative), "utf8");

const ALL_STATES: PublicDuesCellState[] = [
  "paid",
  "unpaid",
  "not_recorded",
  "not_due",
  "unvalued",
];

function sampleRows(): PublicDuesRow[] {
  return [
    {
      houseNo: "4 E - 01A",
      headName: "RIZKI",
      cells: Array.from({ length: 12 }, (_, index) => ({
        month: index + 1,
        state: ALL_STATES[index % ALL_STATES.length],
      })),
    },
  ];
}

describe("Halaman Iuran Warga route and metadata (ADR 0019, 0025)", () => {
  const page = read("app/iuran-warga/page.tsx");

  it("is a public server page without the admin shell or requireUser", () => {
    expect(page).not.toContain("requireUser");
    expect(page).not.toContain("@/lib/server/auth");
    expect(page).not.toContain("PageHeader");
    expect(page).not.toContain("Sidebar");
    expect(page).not.toContain("WriteTrigger");
    expect(page).not.toContain("WritePanel");
    expect(page).toContain("getPublicDues");
    expect(page).toContain("isGoogleConfigured()");
    expect(page).toContain("isDemoMode()");
    expect(page).toContain("toPageError(error)");
  });

  it("only passes public rows through to the matrix", () => {
    expect(page).toContain("PublicDuesMatrix rows={data.rows}");
    expect(page).not.toContain("household");
    expect(page).not.toMatch(/data\.rows.*\.id\b/);
  });

  it("sends noindex and nofollow metadata", () => {
    expect(page).toContain("export const metadata");
    expect(page).toMatch(/robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/);
  });

  it("uses the current WIB year and a ?tahun=YYYY selector", () => {
    expect(page).toContain("todayISO()");
    expect(page).toContain("Segmented");
    expect(page).toContain("?tahun=${year}");
    expect(page).toContain("?tahun=${displayYear}");
  });

  it("shows a friendly public message instead of internal config details", () => {
    expect(page).toContain("Data iuran belum dapat ditampilkan");
    expect(page).toContain("hubungi pengurus RT");
    expect(page).not.toContain("SetupNotice");
    expect(page).not.toContain("loadError.message");
    expect(page).not.toContain("loadError.code");
    expect(page).not.toContain("Google Sheets");
    expect(page).not.toContain("GOOGLE_");
    expect(page).not.toContain("SUPABASE_");
    expect(page).not.toContain("spreadsheet");
  });

  it("does not link to internal admin pages", () => {
    expect(page).not.toContain('href="/iuran"');
    expect(page).not.toContain('href="/tunggakan"');
    expect(page).not.toContain('href="/tarif"');
    expect(page).not.toContain('href="/transaksi"');
  });
});

describe("Halaman Iuran Warga matrix (ADR 0021–0024)", () => {
  const matrixSource = read("components/public-dues/public-dues-matrix.tsx");

  it("renders house no, head name, 12 months, all status labels and a legend", () => {
    const html = renderToStaticMarkup(
      createElement(PublicDuesMatrix, { rows: sampleRows(), year: 2026 }),
    );
    expect(html).toContain("Nomor Rumah");
    expect(html).toContain("Nama Kepala Keluarga");
    expect(html).toContain("4 E - 01A");
    expect(html).toContain("RIZKI");
    expect(html).toContain("Status iuran 2026");
    for (const label of [
      "Lunas",
      "Belum lunas",
      "Tidak tercatat",
      "Belum jatuh tempo",
      "Belum ada tarif",
    ]) {
      expect(html, label).toContain(label);
    }
    for (const month of [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "Mei",
      "Jun",
      "Jul",
      "Agu",
      "Sep",
      "Okt",
      "Nov",
      "Des",
    ]) {
      expect(html, month).toContain(month);
    }
    expect(html).toContain("Legenda status");
    // Each status has both a visible symbol and screen-reader text.
    for (const symbol of ["✓", "!", "·", "–", "?"]) {
      expect(html, symbol).toContain(symbol);
    }
    expect(html).toContain("sr-only");
  });

  it("does not read or render internal IDs from the rows", () => {
    // The matrix receives only public fields; keys use the public house number.
    expect(matrixSource).not.toContain("household");
    expect(matrixSource).not.toMatch(/\.id\b/);
    expect(matrixSource).not.toContain("joinedOn");
    expect(matrixSource).toContain("row.houseNo");
    expect(matrixSource).toContain("row.headName");
    expect(matrixSource).toContain("key={`${row.houseNo}-${index}`}");

    const html = renderToStaticMarkup(
      createElement(PublicDuesMatrix, { rows: sampleRows(), year: 2026 }),
    );
    expect(html).not.toContain("kk-secret-id");
    expect(html).not.toMatch(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
    );
  });

  it("does not leak amounts, receipts, payment dates, IDs or cash data", () => {
    const html = renderToStaticMarkup(
      createElement(PublicDuesMatrix, { rows: sampleRows(), year: 2026 }),
    );
    expect(html).not.toContain("Rp");
    expect(html).not.toContain("65000");
    expect(html).not.toContain("KT-");
    expect(html).not.toContain("kuitansi");
    expect(html).not.toContain("saldo");
    expect(html).not.toContain("2026-12-");
  });

  it("puts the legend and note above the table", () => {
    const html = renderToStaticMarkup(
      createElement(PublicDuesMatrix, { rows: sampleRows(), year: 2026 }),
    );
    const tableAt = html.indexOf("<table");
    expect(tableAt).toBeGreaterThan(0);
    expect(html.indexOf("Legenda status")).toBeGreaterThan(0);
    expect(html.indexOf("Legenda status")).toBeLessThan(tableAt);
    expect(html.indexOf("Tidak tercatat berarti")).toBeGreaterThan(0);
    expect(html.indexOf("Tidak tercatat berarti")).toBeLessThan(tableAt);
    expect(html.indexOf("Bulan berjalan yang belum dibayar")).toBeLessThan(
      tableAt,
    );
  });

  it("scrolls inside the table wrapper so the month header can stick", () => {
    const html = renderToStaticMarkup(
      createElement(PublicDuesMatrix, { rows: sampleRows(), year: 2026 }),
    );
    expect(html).toContain("max-h-[70dvh] overflow-auto");
    expect(html).toContain("sticky top-0");
    expect(html).toContain("sticky top-0 left-0");
    expect(html).toContain("overflow-auto");
    expect(html).not.toContain("overflow-x-auto");
    expect(html).toContain("<table");
  });

  it("uses a combined sticky KK column below sm and separate desktop columns", () => {
    const html = renderToStaticMarkup(
      createElement(PublicDuesMatrix, { rows: sampleRows(), year: 2026 }),
    );
    expect(html).toContain("Nomor Rumah / Nama KK");
    expect(html).toContain("sm:hidden");
    expect(html).toContain("sm:table-cell");
    expect(html).toContain("w-[9.5rem]");
    // Both the house number and the name appear inside the combined row header.
    expect(html).toMatch(
      /<th scope="row" class="[^"]*sm:hidden[^"]*">[\s\S]*?4 E - 01A[\s\S]*?RIZKI[\s\S]*?<\/th>/,
    );
  });

  it("uses row headers, a hidden caption and an h2 title", () => {
    const html = renderToStaticMarkup(
      createElement(PublicDuesMatrix, { rows: sampleRows(), year: 2026 }),
    );
    expect(html).toContain("<h2");
    expect(html).not.toContain("<h3");
    expect(html).toContain("<caption");
    expect(html).toContain("Status iuran 2026 untuk 1 KK aktif");
    expect(html).toMatch(/<th scope="row"/);
    expect(html).toMatch(/<th[^>]*scope="col"/);
  });
});

describe("Iuran Warga sidebar item (ADR 0025)", () => {
  const nav = read("components/shell/navigation.tsx");
  const sidebar = read("components/shell/sidebar-nav.tsx");

  it("adds Iuran Warga to the Iuran group for both signed-in roles", () => {
    expect(nav).toContain('label: "Iuran"');
    expect(nav).toContain('href: "/iuran-warga"');
    expect(nav).toContain('label: "Iuran Warga"');
    expect(nav).toContain("newTab: true");
  });

  it("opens in a new tab with rel noopener noreferrer and a screen-reader hint", () => {
    expect(sidebar).toContain('target="_blank"');
    expect(sidebar).toContain('rel="noopener noreferrer"');
    expect(sidebar).toContain("item.newTab");
    expect(sidebar).toContain("(tab baru)");
    // New-tab items never show the active state.
    expect(sidebar).toContain("!item.newTab && isActivePath");
  });
});

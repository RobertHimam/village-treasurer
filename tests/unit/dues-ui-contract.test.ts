import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (relative: string) =>
  readFileSync(path.join(root, relative), "utf8");

describe("iuran payment form (ADR 0010)", () => {
  const form = read("components/dues/dues-payment-form.tsx");

  it("sends the idempotency key and the chosen KK as hidden fields", () => {
    expect(form).toMatch(/<input type="hidden" name="id" value=\{id\} \/>/);
    expect(form).toMatch(
      /<input type="hidden" name="householdId" value=\{householdId\} \/>/,
    );
  });

  it("ticks periods by value and disables the ones already paid", () => {
    expect(form).toContain('type="checkbox"');
    expect(form).toContain('name="periods"');
    expect(form).toContain('value={key}');
    expect(form).toContain("disabled={blocked}");
    expect(form).toContain("lunas");
  });

  it("blocks periods before the KK joined and marks pending ones", () => {
    expect(form).toContain("isBeforeJoin(period)");
    expect(form).toContain("sebelum gabung");
    expect(form).toContain("pendingByHousehold");
    expect(form).toContain("tertunda");
  });

  it("caps the payment date at today and auto-fills the exact total", () => {
    expect(form).toContain('type="date"');
    expect(form).toContain("max={today}");
    expect(form).toContain("setAmount(sum > 0 ? String(sum) : \"\")");
    expect(form).toContain("Tagihan terpilih");
    expect(form).toContain("pembayaran sebagian");
  });

  it("is reachable from the sidebar under Iuran", () => {
    const nav = read("components/shell/navigation.tsx");
    expect(nav).toContain('{ href: "/tarif", label: "Tarif"');
    expect(nav).toContain('{ href: "/iuran", label: "Iuran"');
    expect(nav).toContain('{ href: "/tunggakan", label: "Tunggakan"');
  });
});

describe("tarif page (ADR 0007)", () => {
  const page = read("app/(app)/tarif/page.tsx");
  const form = read("components/rates/rate-form.tsx");

  it("says old rows are never edited, only added", () => {
    expect(page).toContain("Tarif lama tidak pernah diubah");
    expect(page).toContain("baris baru dengan tanggal berlaku");
    expect(page).toContain("Total = Kas RT + DANSOS + 17-an");
  });

  it("shows the three parts and the total in rupiah", () => {
    expect(page).toContain("formatRupiah(rate.kasRt)");
    expect(page).toContain("formatRupiah(rate.dansos)");
    expect(page).toContain("formatRupiah(rate.seventeen)");
    expect(page).toContain("tabular-nums");
  });

  it("checks the parts against the total while typing", () => {
    expect(form).toContain('key: "total"');
    expect(form).toContain("name={field.key}");
    expect(form).toContain('name="effectiveFrom"');
    expect(form).toContain("ketiga bagian");
    expect(form).toContain("Simpan tarif baru");
  });
});

describe("kuitansi screen (ADR 0010)", () => {
  const page = read("app/(app)/iuran/[kuitansi]/page.tsx");

  it("reopens one receipt by number with its full detail", () => {
    expect(page).toContain("getReceipt(");
    expect(page).toContain("receipt.number");
    expect(page).toContain("receipt.split.kasRt");
    expect(page).toContain("receipt.total");
    expect(page).toContain("Bendahara RT");
    expect(page).toContain("household.headName");
  });

  it("can be printed and linked back to the list", () => {
    expect(page).toContain("PrintButton");
    expect(page).toContain('href="/iuran"');
  });

  it("404s on an unknown receipt instead of showing an empty screen", () => {
    expect(page).toContain("notFound()");
    expect(page).toContain("NotFoundError");
  });
});

describe("tunggakan screen (ADR 0011)", () => {
  const page = read("app/(app)/tunggakan/page.tsx");

  it("offers both tabs: list and matrix", () => {
    const list = read("components/dues/arrears-list.tsx");
    expect(list).toContain("Daftar tunggakan");
    expect(page).toContain('label: "Daftar"');
    expect(page).toContain('label: "Matriks"');
    expect(page).toContain("Matriks bayar");
    expect(page).toContain("tampilan=${view}");
    expect(page).toContain('showMatrix ? "matriks" : "daftar"');
  });

  it("sorts by the oldest unpaid period and shows the totals", () => {
    const list = read("components/dues/arrears-list.tsx");
    expect(list).toContain("Diurutkan dari periode tertunggak paling lama");
    expect(list).toContain("entry.unpaid.length");
    expect(list).toContain("formatRupiah(entry.total)");
    expect(page).toContain("KK menunggak");
  });

  it("marks the matrix cells and explains the running month", () => {
    expect(page).toContain("cell.state");
    expect(page).toContain("belum jatuh tempo");
    expect(page).toContain("setelah bulannya selesai");
    expect(page).toContain("tabular-nums");
  });

  it("shows months before per-KK recording as not recorded", () => {
    expect(page).toContain("not_recorded");
    expect(page).toContain("tidak tercatat per KK");
    expect(page).toContain("recordingStartsOn");
  });
});

describe("recovery of a half-written payment (P1-2)", () => {
  const panel = read("components/dues/pending-payments.tsx");
  const page = read("app/(app)/iuran/page.tsx");

  it("lists pending payments above the form with both actions", () => {
    expect(page).toContain("PendingPayments");
    expect(page).toContain("listPendingDues");
    expect(panel).toContain("Lanjutkan pembayaran");
    expect(panel).toContain("Batalkan pembayaran");
    expect(panel).toContain("resumeDuesPaymentAction");
    expect(panel).toContain("cancelDuesPaymentAction");
  });

  it("shows what is already written per tab, not a generic error", () => {
    expect(panel).toContain("Sudah tertulis");
    expect(panel).toContain("payment.written");
    expect(panel).toContain("payment.receiptNo");
    expect(panel).toContain("formatRupiah(payment.amount)");
  });
});

describe("receipt number format (PRD §3.5)", () => {
  it("shows and links KT-YYYYMM-#### everywhere", () => {
    const list = read("components/dues/receipt-browser.tsx");
    expect(list).toContain("receipt.number");
    const receipt = read("app/(app)/iuran/[kuitansi]/page.tsx");
    expect(receipt).toContain("receipt.number");
  });

  it("shows the payment date as dd/mm/yyyy, not raw ISO", () => {
    const list = read("components/dues/receipt-browser.tsx");
    expect(list).toContain("formatDateID(receipt.date)");
    expect(list).not.toContain("{receipt.date}");
  });
});

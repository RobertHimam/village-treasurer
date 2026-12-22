import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  activeWriteSuccess,
  latestMutationFeedback,
  makeWriteSuccessEntry,
  shouldClearSuccessForAction,
  shouldResetWriteSuccess,
  shouldShowActionMessage,
  visibleFieldErrors,
} from "@/lib/form-feedback";
import { hrefWithoutAksi } from "@/lib/navigation";
import { IDLE_STATE, type ActionState } from "@/lib/server/action-result";

const root = process.cwd();
const read = (relative: string) =>
  readFileSync(path.join(root, relative), "utf8");

describe("stale form errors clear after editing", () => {
  it("filters field errors for edited keys only", () => {
    const errors = {
      total: "Total harus sama dengan jumlah ketiga bagian.",
      kasRt: "Nominal Kas RT wajib diisi.",
    };
    expect(visibleFieldErrors(errors, new Set())).toEqual(errors);
    expect(visibleFieldErrors(errors, new Set(["total"]))).toEqual({
      kasRt: "Nominal Kas RT wajib diisi.",
    });
    expect(
      visibleFieldErrors(errors, new Set(["total", "kasRt"])),
    ).toBeUndefined();
    expect(visibleFieldErrors(undefined, new Set(["total"]))).toBeUndefined();
  });

  it("hides the stale summary alert while field errors remain inline", () => {
    const errorState: ActionState = {
      status: "error",
      message: "Total harus sama dengan jumlah ketiga bagian, yaitu Rp 65.000.",
      fieldErrors: { total: "Total harus sama dengan jumlah ketiga bagian." },
    };
    expect(shouldShowActionMessage(errorState, new Set())).toBe(true);
    expect(shouldShowActionMessage(errorState, new Set(["total"]))).toBe(false);
    // A server error without field mapping still shows.
    const plainError: ActionState = { status: "error", message: "Gagal." };
    expect(shouldShowActionMessage(plainError, new Set(["total"]))).toBe(true);
    // Success messages keep showing (the write banner flow depends on it).
    const successState: ActionState = { status: "success", message: "Tersimpan." };
    expect(shouldShowActionMessage(successState, new Set(["total"]))).toBe(true);
    expect(
      shouldShowActionMessage({ status: "idle" }, new Set()),
    ).toBe(false);
  });

  it("keeps a save banner only for the book/KK context that produced it", () => {
    const entry = makeWriteSuccessEntry(
      "Transaksi tersimpan. Saldo buku sekarang Rp 11.655.800.",
      "book-rt",
    );
    expect(activeWriteSuccess(entry, "book-rt")).toBe(entry.message);
    expect(activeWriteSuccess(entry, "book-dansos")).toBeNull();
    expect(shouldResetWriteSuccess(entry, "book-rt")).toBe(false);
    expect(shouldResetWriteSuccess(entry, "book-dansos")).toBe(true);
    expect(activeWriteSuccess(null, "book-rt")).toBeNull();

    // A fresh save in the new context (and removing ?aksi=baru without
    // changing the context) keeps its own banner visible.
    const newSave = makeWriteSuccessEntry(
      "Kuitansi KT-202612-0001 tersimpan.",
      "kk-01",
    );
    expect(activeWriteSuccess(newSave, "kk-01")).toBe(newSave.message);
    expect(shouldResetWriteSuccess(newSave, "kk-01")).toBe(false);
  });

  it("only clears the write banner for a different successful mutation", () => {
    const success: ActionState = { status: "success", message: "Dihapus." };
    const same = success;
    const newer: ActionState = { status: "success", message: "Diedit." };
    expect(shouldClearSuccessForAction(success, null)).toBe(true);
    expect(shouldClearSuccessForAction(same, same)).toBe(false);
    expect(shouldClearSuccessForAction(newer, same)).toBe(true);
    expect(
      shouldClearSuccessForAction({ status: "error", message: "Gagal" }, same),
    ).toBe(false);
    expect(shouldClearSuccessForAction({ status: "idle" }, same)).toBe(false);
  });
});

describe("latest list mutation feedback", () => {
  it("shows only the newest edit/delete result and never two side by side", () => {
    const updateOk: ActionState = {
      status: "success",
      message: "Perubahan tersimpan. Saldo buku sekarang Rp 11.710.800.",
    };
    const deleteOk: ActionState = {
      status: "success",
      message: "Transaksi terakhir dihapus.",
    };
    let pair = latestMutationFeedback(
      { update: IDLE_STATE, delete: IDLE_STATE, latest: null },
      { update: updateOk, delete: IDLE_STATE },
    );
    expect(pair.latest).toBe(updateOk);

    // Edit succeeded, then delete succeeded: only delete stays visible.
    pair = latestMutationFeedback(pair, {
      update: updateOk,
      delete: deleteOk,
    });
    expect(pair.latest).toBe(deleteOk);

    // Same references do not change the latest feedback.
    const unchanged = latestMutationFeedback(pair, {
      update: updateOk,
      delete: deleteOk,
    });
    expect(unchanged.latest).toBe(deleteOk);

    // Delete succeeded first, then edit succeeded: only edit stays visible.
    const newerUpdate: ActionState = {
      status: "success",
      message: "Perubahan tersimpan. Saldo buku sekarang Rp 11.707.800.",
    };
    const afterEdit = latestMutationFeedback(pair, {
      update: newerUpdate,
      delete: deleteOk,
    });
    expect(afterEdit.latest).toBe(newerUpdate);

    // An error from a new action also becomes the latest feedback.
    const deleteError: ActionState = {
      status: "error",
      message: "Hapus gagal.",
    };
    const afterError = latestMutationFeedback(afterEdit, {
      update: newerUpdate,
      delete: deleteError,
    });
    expect(afterError.latest).toBe(deleteError);
  });
});

describe("aksi=baru URL cleanup", () => {
  it("removes only aksi and preserves buku/kk context parameters", () => {
    expect(hrefWithoutAksi("/transaksi", "buku=b-dansos&aksi=baru")).toBe(
      "/transaksi?buku=b-dansos",
    );
    expect(hrefWithoutAksi("/transaksi", new URLSearchParams("aksi=baru"))).toBe(
      "/transaksi",
    );
    expect(hrefWithoutAksi("/iuran", "aksi=baru&kk=kk-01")).toBe(
      "/iuran?kk=kk-01",
    );
    expect(hrefWithoutAksi("/transaksi", "buku=b-rt")).toBe(
      "/transaksi?buku=b-rt",
    );
  });
});

describe("write banner clearing contract", () => {
  it("exports a clear hook called by every non-save mutation", () => {
    const panel = read("components/shell/write-panel.tsx");
    expect(panel).toContain("export function useClearWriteSuccess");
    expect(panel).toContain("shouldClearSuccessForAction");
    expect(panel).toContain("useCallback(() => setSuccessEntry(null), [])");
    expect(panel).toContain("activeWriteSuccess");
    expect(panel).toContain("makeWriteSuccessEntry");
    expect(panel).toContain("resetKey");
    expect(panel).toContain("export function useWriteResetSignal");
    expect(panel).toContain("export function useLatestMutationFeedback");
    expect(panel).toContain("latestMutationFeedback");
    expect(panel).toContain("hrefWithoutAksi");
    expect(panel).not.toContain("router.replace(pathname");
    expect(panel).toContain('role="status"');
    expect(panel).toContain("onClick={context.clearSuccess}");

    const transaksi = read("app/(app)/transaksi/page.tsx");
    expect(transaksi).toContain(
      '<WriteProvider resetKey={selected?.id ?? "no-book"}>',
    );
    const iuran = read("app/(app)/iuran/page.tsx");
    expect(iuran).toContain('<WriteProvider resetKey={params.kk ?? "all"}>');
    const browser = read("components/transactions/transaction-browser.tsx");
    expect(browser).toContain("useWriteResetSignal");
    expect(browser).toContain("key={`${bookId}-${resetSignal}`}");

    for (const file of [
      "components/transactions/transaction-list.tsx",
      "components/books/book-row.tsx",
      "components/households/household-row.tsx",
      "components/dues/pending-payments.tsx",
    ]) {
      const source = read(file);
      expect(source, file).toContain("useClearWriteSuccess");
    }
  });

  it("resets old list mutation feedback after a new save or context switch", () => {
    for (const file of [
      "components/books/book-row.tsx",
      "components/households/household-row.tsx",
    ]) {
      const source = read(file);
      expect(source, file).toContain("useWriteResetSignal");
      expect(source, file).toContain("key={resetSignal}");
      expect(source, file).toContain("useLatestMutationFeedback");
    }
    const pending = read("components/dues/pending-payments.tsx");
    expect(pending).toContain("useWriteResetSignal");
    expect(pending).toContain("${resetSignal}");
    expect(pending).toContain("useLatestMutationFeedback");
    expect(pending).toContain("PaymentRecovery");

    const list = read("components/transactions/transaction-list.tsx");
    expect(list).toContain("useLatestMutationFeedback");
    expect(list).toContain("topFeedback");
    expect(list).not.toContain("updateState.status !== \"idle\" && updateState.status !== \"error\" ? (");
  });

  it("keeps radios, checkboxes and selects synced after server actions", () => {
    const transaction = read("components/transactions/transaction-form.tsx");
    expect(transaction).toContain("useActionSyncKey");
    expect(transaction).toContain("key={`type-${syncKey}`}");
    const dues = read("components/dues/dues-payment-form.tsx");
    expect(dues).toContain("useActionSyncKey");
    expect(dues).toContain("key={`periods-${syncKey}`}");
    expect(dues).toContain("key={`kk-${syncKey}`}");
    const transfer = read("components/transfers/transfer-form.tsx");
    expect(transfer).toContain("useActionSyncKey");
    expect(transfer).toContain("key={`books-${syncKey}`}");
    expect(transfer).toContain("key={`force-${syncKey}`}");
    expect(transfer).not.toContain("descriptionRef");
    expect(transfer).toContain("value={description}");
    expect(transfer).toContain("value={date}");
  });

  it("keeps transaction edit fields controlled with stale errors cleared", () => {
    const list = read("components/transactions/transaction-list.tsx");
    expect(list).toContain("TransactionEditForm");
    expect(list).toContain("useEditedActionFields(updateState)");
    expect(list).toContain("editBaseline");
    expect(list).toContain("value={date}");
    expect(list).toContain("value={type}");
    expect(list).toContain("value={amount}");
    expect(list).toContain("value={description}");
    expect(list).toContain("setDate(event.target.value)");
    expect(list).toContain("setType(event.target.value as");
    expect(list).toContain("setAmount(event.target.value)");
    expect(list).toContain("setDescription(event.target.value)");
    expect(list).not.toContain("defaultValue={editingRow.date}");
  });

  it("keeps transaction description and date controlled across server errors", () => {
    const form = read("components/transactions/transaction-form.tsx");
    expect(form).not.toContain("descriptionRef");
    expect(form).toContain('const [description, setDescription] = useState("")');
    expect(form).toContain("value={description}");
    expect(form).toContain("setDescription(event.target.value)");
    expect(form).toContain("const [date, setDate] = useState(today)");
    expect(form).toContain("value={date}");
  });

  it("wires the edited-fields hook into rate, transaction, dues, transfer, book and KK forms", () => {
    for (const file of [
      "components/rates/rate-form.tsx",
      "components/transactions/transaction-form.tsx",
      "components/dues/dues-payment-form.tsx",
      "components/transfers/transfer-form.tsx",
      "components/books/book-form.tsx",
      "components/households/household-form.tsx",
    ]) {
      const source = read(file);
      expect(source, file).toContain("useEditedActionFields");
      expect(source, file).toContain(
        "{showMessage ? <FormMessage state={state} /> : null}",
      );
    }
  });
});

describe("custom control focus and ARIA contracts", () => {
  it("adds focus-visible rings to sr-only radios and checkboxes", () => {
    const transaction = read("components/transactions/transaction-form.tsx");
    expect(transaction).toContain("has-[:focus-visible]:ring-[4px]");
    expect(transaction).toContain("has-[:focus-visible]:border-blue");
    const dues = read("components/dues/dues-payment-form.tsx");
    expect(dues).toContain("has-[:focus-visible]:ring-[4px]");
    expect(dues).toContain("has-[:focus-visible]:border-blue");
  });

  it("links the transaction nominal to both help text and error container", () => {
    const transaction = read("components/transactions/transaction-form.tsx");
    expect(transaction).toContain("${uid}-amount-help ${uid}-amount-error");
    expect(transaction).toContain('id={`${uid}-amount-error`}');
  });
});

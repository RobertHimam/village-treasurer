import { describe, expect, it, vi } from "vitest";
import {
  failure,
  toActionState,
} from "@/lib/server/action-result";
import {
  ConfigurationError,
  DuplicateIdError,
  ValidationError,
  VerificationError,
} from "@/lib/server/errors";

describe("action state mapping", () => {
  it("keeps field errors from validation", () => {
    const state = toActionState(
      new ValidationError("Tanggal tidak valid.", { date: "Format salah" }),
    );
    expect(state).toMatchObject({
      status: "error",
      message: "Tanggal tidak valid.",
      fieldErrors: { date: "Format salah" },
    });
  });

  it("marks a verification failure as unverified, not a retryable error", () => {
    const state = toActionState(new VerificationError());
    expect(state.status).toBe("unverified");
    expect(state.message).toMatch(/jangan simpan ulang/i);
    expect(state.code).toBe("V-001");
  });

  it("passes a duplicate-id message through", () => {
    const state = toActionState(new DuplicateIdError());
    expect(state.status).toBe("error");
    expect(state.message).toMatch(/sudah tersimpan/);
  });

  it("shows the configuration message with its code", () => {
    const state = toActionState(new ConfigurationError("Kunci tulis belum ada. (K-500)"));
    expect(state).toMatchObject({ status: "error", code: "configuration" });
  });

  it("maps a Google API 403 to a short Indonesian message", () => {
    const error = new Error("Google Sheets API 403: denied") as Error & {
      status: number;
    };
    error.name = "SheetsApiError";
    error.status = 403;
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const state = toActionState(error);
    expect(state).toMatchObject({ status: "error", code: "S-403" });
    expect(state.message).toMatch(/Akses ke spreadsheet ditolak/);
    expect(state.message).not.toContain("Google Sheets API");
    spy.mockRestore();
  });

  it("maps a network failure to S-NET", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const state = toActionState(new TypeError("fetch failed"));
    expect(state).toMatchObject({ status: "error", code: "S-NET" });
    spy.mockRestore();
  });

  it("never leaks an unknown error message", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const state = toActionState(new Error("stack trace secret"));
    expect(state.message).not.toContain("stack trace secret");
    expect(state.code).toBe("S-000");
    spy.mockRestore();
  });

  it("rethrows Next redirect errors instead of swallowing them", () => {
    const redirect = new Error("redirect") as Error & { digest: string };
    redirect.digest = "NEXT_REDIRECT;replace;/login;307;";
    expect(() => failure(redirect)).toThrow(redirect);
  });
});

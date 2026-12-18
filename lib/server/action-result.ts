import { AppError, DuesPaymentPendingError, ValidationError, VerificationError } from "./errors";

export interface ActionState {
  status: "idle" | "error" | "success" | "warning" | "unverified";
  message?: string;
  fieldErrors?: Record<string, string>;
  warning?: string;
  /** Short code the user can quote to the admin. */
  code?: string;
}

export const IDLE_STATE: ActionState = { status: "idle" };

export function success(message: string): ActionState {
  return { status: "success", message };
}

/**
 * Next signals redirect()/notFound() by throwing a tagged error. A server
 * action's try/catch must let those through, otherwise the redirect is
 * swallowed and the user stays on a stale page.
 */
function isFrameworkError(error: unknown): boolean {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return (
    typeof digest === "string" &&
    (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_NOT_FOUND"))
  );
}

export function failure(error: unknown): ActionState {
  if (isFrameworkError(error)) throw error;
  return toActionState(error);
}

export function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export function readBoolean(formData: FormData, key: string): boolean {
  const value = formData.get(key);
  return value === "on" || value === "true" || value === "1";
}

interface SheetsErrorLike extends Error {
  status: number;
}

function isSheetsApiError(error: unknown): error is SheetsErrorLike {
  return (
    error instanceof Error &&
    error.name === "SheetsApiError" &&
    typeof (error as { status?: unknown }).status === "number"
  );
}

function isNetworkError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "TypeError" || /fetch failed/i.test(error.message))
  );
}

/**
 * Map technical failures to a short Indonesian message plus a code the user can
 * quote. Internal detail goes to the server log only (Nanami #15, L S5).
 */
export function toActionState(error: unknown): ActionState {
  if (error instanceof ValidationError) {
    return {
      status: "error",
      message: error.message,
      fieldErrors: error.fieldErrors,
    };
  }
  if (error instanceof VerificationError) {
    return { status: "unverified", message: error.message, code: "V-001" };
  }
  if (error instanceof DuesPaymentPendingError) {
    // Not "already saved": the payment stopped halfway and has a recovery path.
    return { status: "unverified", message: error.message, code: error.code };
  }
  if (error instanceof AppError) {
    return { status: "error", message: error.message, code: error.code };
  }
  if (isSheetsApiError(error)) {
    console.error("Google Sheets error:", error.status, error.message);
    if (error.status === 401 || error.status === 403) {
      return {
        status: "error",
        message:
          "Akses ke spreadsheet ditolak. Hubungi admin untuk memeriksa izin akun aplikasi.",
        code: "S-403",
      };
    }
    if (error.status === 404) {
      return {
        status: "error",
        message:
          "Spreadsheet tidak ditemukan. Hubungi admin untuk memeriksa pengaturan.",
        code: "S-404",
      };
    }
    if (error.status === 429) {
      return {
        status: "error",
        message:
          "Terlalu banyak permintaan ke spreadsheet. Tunggu sebentar lalu coba lagi.",
        code: "S-429",
      };
    }
    return {
      status: "error",
      message:
        "Layanan spreadsheet sedang bermasalah. Coba lagi beberapa saat lagi.",
      code: "S-500",
    };
  }
  if (isNetworkError(error)) {
    console.error("Network error:", error);
    return {
      status: "error",
      message:
        "Tidak bisa menghubungi spreadsheet. Periksa koneksi internet lalu coba lagi.",
      code: "S-NET",
    };
  }

  console.error("Server action failed:", error);
  return {
    status: "error",
    message:
      "Terjadi kesalahan yang tidak terduga. Coba lagi; bila tetap gagal, hubungi admin.",
    code: "S-000",
  };
}

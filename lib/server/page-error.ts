import { toActionState } from "./action-result";

export interface PageError {
  message: string;
  code: string;
}

/**
 * Map a failure from a page's data read to a short Indonesian message plus a
 * code. Raw Google API text never reaches the UI (N2).
 */
export function toPageError(error: unknown): PageError {
  const state = toActionState(error);
  return {
    message:
      state.message ??
      "Terjadi kesalahan yang tidak terduga. Coba lagi; bila tetap gagal, hubungi admin.",
    code: state.code ?? "S-000",
  };
}

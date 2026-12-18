import type { ChainBreak } from "@/lib/domain/ledger";

/** Base class for errors that are safe to show to the user. */
export class AppError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  readonly fieldErrors: Record<string, string>;
  constructor(
    message: string,
    fieldErrors: Record<string, string> = {},
  ) {
    super("validation", message);
    this.fieldErrors = fieldErrors;
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Data tidak ditemukan.") {
    super("not_found", message);
  }
}

export class DuplicateIdError extends AppError {
  constructor(
    message = "Transaksi ini sudah tersimpan. Muat ulang halaman sebelum menyimpan lagi.",
  ) {
    super("duplicate_id", message);
  }
}

/**
 * A payment with this id was started but not finished (some rows may be
 * missing). It is not "already saved": the treasurer can resume or cancel it
 * from /iuran instead of being locked out.
 */
export class DuesPaymentPendingError extends AppError {
  constructor(
    message = "Pembayaran iuran ini belum selesai ditulis. Buka halaman Iuran, lalu pilih Lanjutkan atau Batalkan pembayaran yang tertunda.",
  ) {
    super("iuran_pending", message);
  }
}

export class ChainBrokenError extends AppError {
  readonly broken: ChainBreak;
  constructor(broken: ChainBreak) {
    super(
      "chain_broken",
      `Rantai saldo tidak konsisten pada baris ${broken.rowNumber} (seharusnya Rp ${broken.expected.toLocaleString(
        "id-ID",
      )}, tertulis Rp ${broken.actual.toLocaleString(
        "id-ID",
      )}). Penulisan diblokir sampai spreadsheet diperbaiki oleh pengurus.`,
    );
    this.broken = broken;
  }
}

/** A blank row sits between data rows, so `=E{row-1}+…` cannot work. */
export class BlankRowError extends AppError {
  readonly rowNumber: number;
  constructor(rowNumber: number) {
    super(
      "blank_row",
      `Ada baris kosong di nomor ${rowNumber}. Hapus baris kosong itu di spreadsheet agar saldo berurutan, lalu coba lagi.`,
    );
    this.rowNumber = rowNumber;
  }
}

/**
 * The row was appended but the balance did not read back as computed.
 * The row exists, so the user must check it — never resubmit blindly.
 */
export class VerificationError extends AppError {
  constructor(
    message = "Baris sudah ditulis tetapi saldo belum cocok. Muat ulang untuk memeriksa baris terakhir; jangan simpan ulang.",
  ) {
    super("unverified", message);
  }
}

export class LockError extends AppError {
  constructor(
    message = "Sedang ada penyimpanan lain. Coba lagi beberapa detik.",
  ) {
    super("lock_timeout", message);
  }
}

export class DeleteNotAllowedError extends AppError {
  constructor(message: string) {
    super("delete_not_allowed", message);
  }
}

/** The app is misconfigured for safe multi-user operation. */
export class ConfigurationError extends AppError {
  constructor(message: string) {
    super("configuration", message);
  }
}

export function userMessage(error: unknown): string {
  if (error instanceof AppError) return error.message;
  if (error instanceof Error) return error.message;
  return "Terjadi kesalahan. Coba lagi.";
}

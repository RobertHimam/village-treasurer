export type Role = "bendahara" | "ketua_rt";

export type TransactionType = "in" | "out";

export interface Book {
  id: string;
  name: string;
  /** Sheet tab name, e.g. "KAS RT". */
  tab: string;
  description: string;
  active: boolean;
}

export interface Household {
  id: string;
  houseNo: string;
  headName: string;
  active: boolean;
  /** ISO date (yyyy-mm-dd) or empty when unknown. */
  joinedOn: string;
}

export interface LedgerRow {
  /** 1-based sheet row number. */
  rowNumber: number;
  /** ISO date or empty string when the cell is not a date. */
  date: string;
  description: string;
  amountIn: number;
  amountOut: number;
  balance: number;
  id: string;
}

export interface TransactionDraft {
  /** Client-generated uuid, used for idempotency. */
  id: string;
  bookId: string;
  type: TransactionType;
  /** ISO date (yyyy-mm-dd). */
  date: string;
  description: string;
  /** Whole rupiah, > 0. */
  amount: number;
}

export interface TransferDraft {
  /** Client-generated uuid for the outgoing (source) row. */
  outId: string;
  /** Client-generated uuid for the incoming (destination) row. */
  inId: string;
  sourceBookId: string;
  destinationBookId: string;
  date: string;
  description: string;
  amount: number;
}

/** One dues period: a year and a month (1–12). */
export interface DuesPeriod {
  year: number;
  month: number;
}

/**
 * One dues payment. It can settle several periods (ADR 0010), so the periods
 * are ticked rather than typed, and `amount` is what the treasurer actually
 * handed over — it must match the sum of the period rates exactly.
 */
export interface DuesPaymentDraft {
  /** Client-generated uuid, used for idempotency. */
  id: string;
  householdId: string;
  /** Date the money was received (ISO yyyy-mm-dd), never in the future. */
  date: string;
  periods: DuesPeriod[];
  /** Whole rupiah, > 0. */
  amount: number;
}

export type FieldErrors = Record<string, string>;

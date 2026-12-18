/** Rupiah helpers. Amounts are whole rupiah (no cents) throughout the app. */

export const MAX_AMOUNT = 1_000_000_000_000; // 1 triliun, sanity ceiling

export function isWholeRupiah(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value > 0 &&
    value <= MAX_AMOUNT
  );
}

/** Format a number as "Rp 1.234.567". */
export function formatRupiah(value: number): string {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? "-" : "";
  const digits = Math.abs(rounded).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}Rp ${grouped}`;
}

/**
 * Parse a rupiah input as typed by the Bendahara.
 * Accepts "1.234.567", "1234567", "Rp 1.234.567". Decimals are rejected
 * because the domain only allows whole rupiah.
 */
export function parseRupiah(input: string): number | null {
  const cleaned = input
    .trim()
    .replace(/^rp\.?\s*/i, "")
    .replace(/\s+/g, "");
  if (!cleaned) return null;
  if (cleaned.includes(",")) return null;
  if (!/^\d+(\.\d{3})*$|^\d+$/.test(cleaned)) return null;
  const digits = cleaned.replace(/\./g, "");
  const value = Number(digits);
  if (!Number.isSafeInteger(value) || value <= 0) return null;
  return value;
}

export function roundRupiah(value: number): number {
  return Math.round(value * 100) / 100;
}

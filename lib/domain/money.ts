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

/**
 * Short rupiah for compact legends: "Rp 999.500", "Rp 12,4 jt", "Rp 2,15 jt",
 * "Rp 1,2 M". Values below a million stay full; millions and billions use one
 * decimal from 10 units up, up to two decimals below 10 units.
 */
export function formatRupiahCompact(value: number): string {
  const rounded = Math.round(value);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? "-" : "";
  if (abs < 1_000_000) return formatRupiah(rounded);
  if (abs >= 1_000_000_000) {
    const billions = abs / 1_000_000_000;
    const decimals = billions >= 10 ? 1 : 2;
    return `${sign}Rp ${compactNumber(billions, decimals)} M`;
  }
  const millions = abs / 1_000_000;
  const decimals = millions >= 10 ? 1 : 2;
  const text = compactNumber(millions, decimals);
  // Rounding at the very top of the million range must promote, not print
  // "1000 jt".
  if (Number(text.replace(",", ".")) >= 1000) {
    const billions = abs / 1_000_000_000;
    return `${sign}Rp ${compactNumber(billions, 2)} M`;
  }
  return `${sign}Rp ${text} jt`;
}

function compactNumber(value: number, decimals: number): string {
  return value
    .toFixed(decimals)
    .replace(/\.?0+$/, "")
    .replace(".", ",");
}

/** "93,8%" with Indonesian decimal comma. */
export function formatPercentID(value: number, decimals = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(decimals).replace(".", ",")}%`;
}

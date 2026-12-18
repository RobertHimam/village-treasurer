/**
 * Date helpers. The domain stores ISO dates (yyyy-mm-dd); the spreadsheet and
 * the UI use dd/mm/yyyy because the sheet locale is id_ID.
 */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Today in the RT's timezone (WIB), not the server's timezone. */
export function todayISO(now: Date = new Date(), timeZone = "Asia/Jakarta"): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function isValidISODate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return (
    date.getUTCFullYear() === Number(y) &&
    date.getUTCMonth() === Number(m) - 1 &&
    date.getUTCDate() === Number(d)
  );
}

export function isFutureDate(value: string, today: string): boolean {
  return value > today;
}

/** "2026-12-02" -> "02/12/2026" (also used when writing to the sheet). */
export function formatDateID(iso: string): string {
  const match = ISO_DATE.exec(iso);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function parseDateID(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  return isValidISODate(iso) ? iso : null;
}

/**
 * Google Sheets serial date (days since 1899-12-30) -> ISO date.
 * Values read with UNFORMATTED_VALUE + SERIAL_NUMBER arrive this way.
 */
export function serialToISO(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 1) return null;
  const epoch = Date.UTC(1899, 11, 30);
  const date = new Date(epoch + Math.round(serial) * 86_400_000);
  const iso = date.toISOString().slice(0, 10);
  return isValidISODate(iso) ? iso : null;
}

export function isoToSerial(iso: string): number | null {
  if (!isValidISODate(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d);
  const epoch = Date.UTC(1899, 11, 30);
  return Math.round((utc - epoch) / 86_400_000);
}

export function compareISODate(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Human display of a stored date: dd/mm/yyyy, or the raw value if unknown. */
export function describeISODate(value: string): string {
  return isValidISODate(value) ? formatDateID(value) : value || "—";
}

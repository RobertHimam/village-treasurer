/**
 * Spreadsheet cell sanitisation (T1).
 *
 * Every string is written with `valueInputOption=USER_ENTERED`, so a value
 * beginning with `=`, `+`, `-` or `@` would be parsed as a formula. A single
 * leading apostrophe forces text in Sheets and is not shown in the cell.
 *
 * Use this for every string that reaches the spreadsheet: descriptions, book
 * names, KK names, and AUDIT values. Numbers are written as numbers and never
 * pass through here.
 */

const RISKY_PREFIX = /^[=+\-@\t\r]/;

export function sanitizeCellText(value: string): string {
  if (!value) return value;
  // Already escaped: leave it alone so repeated writes stay stable.
  if (value.startsWith("'")) return value;
  return RISKY_PREFIX.test(value) ? `'${value}` : value;
}

/** Sanitise every cell of a row, leaving non-strings untouched. */
export function sanitizeRow(cells: unknown[]): unknown[] {
  return cells.map((cell) =>
    typeof cell === "string" ? sanitizeCellText(cell) : cell,
  );
}

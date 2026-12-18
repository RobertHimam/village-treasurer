/**
 * A1 range helpers.
 *
 * Tab names such as "KAS RT" contain spaces, so every range must quote the tab
 * name (M5). An apostrophe inside a tab name is doubled, as A1 notation
 * requires.
 */

export function quoteTab(tab: string): string {
  return `'${tab.replace(/'/g, "''")}'`;
}

/** Build `'KAS RT'!A1:F10` from a tab name and an A1 fragment. */
export function tabRange(tab: string, a1: string): string {
  return `${quoteTab(tab)}!${a1}`;
}

/** Column letter for a zero-based index (0 -> A). */
export function columnLetter(index: number): string {
  let value = index + 1;
  let letters = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    value = Math.floor((value - 1) / 26);
  }
  return letters;
}

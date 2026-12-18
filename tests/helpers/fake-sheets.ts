import { HttpResponse } from "msw";

type Cell = string | number;

export interface FakeCall {
  method: string;
  path: string;
  range?: string;
  body?: unknown;
  at: number;
}

interface FakeSheet {
  sheetId: number;
  rows: Cell[][];
}

interface DeleteDimensionRequest {
  deleteDimension: {
    range: { sheetId: number; startIndex: number; endIndex: number };
  };
}

interface AddSheetRequest {
  addSheet: { properties: { title: string } };
}

type BatchRequest = DeleteDimensionRequest | AddSheetRequest;

export interface FakeSpreadsheetSeed {
  [tab: string]: { sheetId?: number; rows: Cell[][] };
}

const RANGE = /^(.+)!([A-Z]+)(\d+)(?::([A-Z]+)(\d*))?$/;

function columnIndex(letters: string): number {
  return letters
    .split("")
    .reduce((acc, char) => acc * 26 + (char.charCodeAt(0) - 64), 0) - 1;
}

function asNumber(cell: Cell | undefined): number {
  if (typeof cell === "number") return cell;
  if (typeof cell !== "string") return 0;
  const cleaned = cell.replace(/\s/g, "").replace(/\./g, "").replace(/,/g, ".");
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * A tiny in-memory Google Sheets used by the integration tests. It understands
 * only what the app writes: A..F rows, append, update, deleteDimension,
 * addSheet and the `=E{row-1}+C{row}-D{row}` balance formula.
 */
export class FakeSpreadsheet {
  readonly title = "KAS RT TEST";
  readonly spreadsheetId = "test-spreadsheet";
  readonly sheets = new Map<string, FakeSheet>();
  readonly calls: FakeCall[] = [];
  /** When set, the next single-cell E read returns this value (verify failure). */
  verificationOverride: number | null = null;
  /** Fail the Nth single-cell Saldo read instead of the next one. */
  verificationFailOnCall: number | null = null;
  private eReadCount = 0;

  constructor(seed: FakeSpreadsheetSeed) {
    let nextId = 1;
    for (const [title, sheet] of Object.entries(seed)) {
      this.sheets.set(title, {
        sheetId: sheet.sheetId ?? nextId++,
        rows: sheet.rows.map((row) => [...row]),
      });
    }
  }

  private record(call: Omit<FakeCall, "at">): void {
    this.calls.push({ ...call, at: this.calls.length });
  }

  private sheet(tab: string): FakeSheet {
    const sheet = this.sheets.get(tab);
    if (!sheet) throw new Error(`FakeSpreadsheet: tab "${tab}" tidak ada`);
    return sheet;
  }

  private parseRange(range: string): {
    tab: string;
    startRow: number;
    startCol: number;
    endRow: number | null;
    endCol: number;
  } {
    const match = RANGE.exec(range);
    if (!match) throw new Error(`FakeSpreadsheet: range tidak valid "${range}"`);
    const [, rawTab, startColLetters, startRowText, endColLetters, endRowText] =
      match;
    const tab = rawTab.replace(/^'(.*)'$/, "$1").replace(/''/g, "'");
    return {
      tab,
      startRow: Number(startRowText),
      startCol: columnIndex(startColLetters),
      endRow: endRowText ? Number(endRowText) : null,
      endCol: endColLetters
        ? columnIndex(endColLetters)
        : columnIndex(startColLetters),
    };
  }

  private cellValue(sheet: FakeSheet, row: number, col: number, depth = 0): Cell {
    const cell = sheet.rows[row - 1]?.[col] ?? "";
    // Only the Saldo column (E) carries formulas; other columns are data.
    // A formula the fake cannot evaluate (e.g. the real SCAN array formula) is
    // returned as text, the way Sheets shows an unparseable cell.
    if (col === 4 && typeof cell === "string" && cell.startsWith("=")) {
      try {
        return this.evaluate(sheet, cell, depth + 1);
      } catch {
        return cell;
      }
    }
    return cell;
  }

  private evaluate(sheet: FakeSheet, formula: string, depth: number): number {
    if (depth > 20) throw new Error("FakeSpreadsheet: formula terlalu dalam");
    const compact = formula.replace(/\s/g, "");
    const match = /^=(?:E(\d+)|0)\+C(\d+)-D(\d+)$/.exec(compact);
    if (!match) throw new Error(`FakeSpreadsheet: formula tidak dikenal ${formula}`);
    const previous = match[1]
      ? asNumber(this.cellValue(sheet, Number(match[1]), 4, depth))
      : 0;
    const amountIn = asNumber(this.cellValue(sheet, Number(match[2]), 2, depth));
    const amountOut = asNumber(this.cellValue(sheet, Number(match[3]), 3, depth));
    return previous + amountIn - amountOut;
  }

  private toApiValue(sheet: FakeSheet, row: number, col: number): unknown {
    const value = this.cellValue(sheet, row, col);
    if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value)) {
      return Number(value);
    }
    return value;
  }

  private readRawValues(range: string): unknown[][] {
    const { tab, startRow, startCol, endRow, endCol } = this.parseRange(range);
    const sheet = this.sheet(tab);
    const stopRow = endRow ?? Math.max(sheet.rows.length, startRow);
    const result: unknown[][] = [];
    for (let row = startRow; row <= stopRow; row += 1) {
      if (row > sheet.rows.length && endRow === null) break;
      const cells: unknown[] = [];
      for (let col = startCol; col <= endCol; col += 1) {
        cells.push(sheet.rows[row - 1]?.[col] ?? "");
      }
      result.push(cells);
    }
    return result;
  }

  private clear(range: string): void {
    const { tab, startRow, startCol, endRow, endCol } = this.parseRange(range);
    const sheet = this.sheet(tab);
    const stopRow = endRow ?? sheet.rows.length;
    for (let row = startRow; row <= stopRow; row += 1) {
      if (!sheet.rows[row - 1]) continue;
      for (let col = startCol; col <= endCol; col += 1) {
        if (col < sheet.rows[row - 1].length) sheet.rows[row - 1][col] = "";
      }
    }
  }

  private readValues(range: string): unknown[][] {
    const { tab, startRow, startCol, endRow, endCol } = this.parseRange(range);
    const sheet = this.sheet(tab);

    if (
      startCol === 4 &&
      endCol === 4 &&
      endRow === null &&
      /^[A-Z]+$/.test(range.split("!")[1]?.replace(/\d+/g, "") ?? "")
    ) {
      this.eReadCount += 1;
      if (this.verificationFailOnCall === this.eReadCount) {
        return [[this.verificationOverride ?? -999999]];
      }
      if (this.verificationOverride !== null) {
        const value = this.verificationOverride;
        this.verificationOverride = null;
        return [[value]];
      }
    }

    const lastDataRow = Math.max(
      sheet.rows.length,
      startRow,
      endRow ?? startRow,
    );
    const stopRow = endRow ?? lastDataRow;
    const result: unknown[][] = [];
    for (let row = startRow; row <= stopRow; row += 1) {
      if (row > sheet.rows.length && endRow === null) break;
      const cells: unknown[] = [];
      for (let col = startCol; col <= endCol; col += 1) {
        cells.push(this.toApiValue(sheet, row, col));
      }
      result.push(cells);
    }
    return result;
  }

  private append(range: string, values: Cell[][]): string {
    const { tab, startRow } = this.parseRange(range);
    const sheet = this.sheet(tab);
    const firstRow = Math.max(startRow, sheet.rows.length + 1);
    values.forEach((row, rowOffset) => {
      const target = firstRow + rowOffset - 1;
      while (sheet.rows.length < target) sheet.rows.push([]);
      sheet.rows[target] = [...row];
    });
    const lastRow = firstRow + values.length - 1;
    return `${tab}!A${firstRow}:F${lastRow}`;
  }

  private update(range: string, values: Cell[][]): void {
    const { tab, startRow, startCol } = this.parseRange(range);
    const sheet = this.sheet(tab);
    values.forEach((row, rowOffset) => {
      const targetRow = startRow + rowOffset - 1;
      while (sheet.rows.length <= targetRow) sheet.rows.push([]);
      row.forEach((cell, colOffset) => {
        sheet.rows[targetRow][startCol + colOffset] = cell;
      });
    });
  }

  private applyBatch(requests: BatchRequest[]): void {
    let nextId =
      Math.max(0, ...[...this.sheets.values()].map((sheet) => sheet.sheetId)) + 1;
    for (const request of requests) {
      if ("addSheet" in request) {
        const title = request.addSheet.properties.title;
        this.sheets.set(title, { sheetId: nextId++, rows: [] });
      } else if ("deleteDimension" in request) {
        const { sheetId, startIndex, endIndex } = request.deleteDimension.range;
        const entry = [...this.sheets.entries()].find(
          ([, sheet]) => sheet.sheetId === sheetId,
        );
        if (!entry) throw new Error("deleteDimension: sheetId tidak ada");
        entry[1].rows.splice(startIndex, endIndex - startIndex);
      } else {
        throw new Error(`FakeSpreadsheet: request tidak dikenal ${JSON.stringify(request)}`);
      }
    }
  }

  async respond(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const decodedPath = decodeURIComponent(url.pathname);
    const prefix = `/v4/spreadsheets/${this.spreadsheetId}`;
    const rest = decodedPath.slice(prefix.length);
    const method = request.method.toUpperCase();

    if (rest === "" || rest === "/") {
      this.record({ method, path: rest });
      return HttpResponse.json({
        properties: { title: this.title },
        sheets: [...this.sheets.entries()].map(([title, sheet], index) => ({
          properties: { title, sheetId: sheet.sheetId, index },
        })),
      });
    }

    if (rest.endsWith(":batchUpdate") && method === "POST") {
      const body = (await request.json()) as { requests: BatchRequest[] };
      this.record({ method, path: rest, body });
      this.applyBatch(body.requests);
      return HttpResponse.json({ replies: body.requests.map(() => ({})) });
    }

    if (rest.startsWith("/values/")) {
      const rawRange = rest.slice("/values/".length);
      const isClear = rawRange.endsWith(":clear");
      const range = rawRange.replace(/:append$/, "").replace(/:clear$/, "");
      if (method === "POST" && isClear) {
        this.record({ method, path: rest, range });
        this.clear(range);
        return HttpResponse.json({ clearedRange: range });
      }
      if (method === "GET") {
        this.record({ method, path: rest, range });
        const render = url.searchParams.get("valueRenderOption") ?? "UNFORMATTED_VALUE";
        return HttpResponse.json({
          values:
            render === "FORMULA"
              ? this.readRawValues(range)
              : this.readValues(range),
        });
      }
      if (method === "POST" && url.searchParams.has("valueInputOption")) {
        const body = (await request.json()) as { values: Cell[][] };
        this.record({ method, path: rest, range, body });
        const updatedRange = this.append(range, body.values);
        return HttpResponse.json({
          updates: {
            updatedRange,
            updatedRows: body.values.length,
            updatedCells: body.values.length * 6,
          },
        });
      }
      if (method === "PUT") {
        const body = (await request.json()) as { values: Cell[][] };
        this.record({ method, path: rest, range, body });
        const { tab, startRow, startCol } = this.parseRange(range);
        const anchor = this.sheet(tab).rows[0]?.[4];
        // Emulate Sheets: an array formula anchored in E1 owns the column, so
        // writing below it is rejected until the formula is removed.
        if (
          startCol === 4 &&
          startRow >= 2 &&
          typeof anchor === "string" &&
          anchor.startsWith("=")
        ) {
          return HttpResponse.json(
            {
              error: {
                code: 400,
                message: "You can't overwrite an array formula",
              },
            },
            { status: 400 },
          );
        }
        this.update(range, body.values);
        return HttpResponse.json({ updatedRows: body.values.length });
      }
    }

    this.record({ method, path: rest });
    return HttpResponse.json({ error: "unhandled" }, { status: 404 });
  }
}

/**
 * Thin Google Sheets v4 client over REST + fetch. Server-only.
 *
 * Using fetch directly (instead of googleapis) keeps the request shape visible
 * and makes the write protocol testable with msw: every call the app makes to
 * Google goes through this one class.
 */
import "server-only";
import type { TokenProvider } from "./auth";
import { tabRange } from "./range";

const API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";

export interface SheetMeta {
  title: string;
  sheetId: number;
  index: number;
}

export interface SpreadsheetMeta {
  title: string;
  sheets: SheetMeta[];
}

export interface AppendResult {
  /** e.g. "KAS RT!A20:F20" */
  updatedRange: string;
  updatedRows: number;
  /** 1-based row number parsed from updatedRange. */
  rowNumber: number;
}

export type ValueRenderOption =
  | "FORMATTED_VALUE"
  | "UNFORMATTED_VALUE"
  | "FORMULA";

export interface ReadOptions {
  valueRenderOption?: ValueRenderOption;
}

export interface WriteOptions {
  valueInputOption?: "USER_ENTERED" | "RAW";
}

export interface SheetsApi {
  getSpreadsheet(): Promise<SpreadsheetMeta>;
  getValues(range: string, options?: ReadOptions): Promise<unknown[][]>;
  appendValues(
    tab: string,
    values: unknown[][],
    options?: { range?: string; valueInputOption?: "USER_ENTERED" | "RAW" },
  ): Promise<AppendResult>;
  updateValues(
    range: string,
    values: unknown[][],
    options?: WriteOptions,
  ): Promise<void>;
  clearValues(range: string): Promise<void>;
  batchUpdate(requests: unknown[]): Promise<void>;
}

export class SheetsApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "SheetsApiError";
  }
}

export function parseRowNumber(updatedRange: string): number {
  const match = /![A-Z]+(\d+)/.exec(updatedRange);
  if (!match) {
    throw new Error(`Tidak bisa membaca nomor baris dari "${updatedRange}".`);
  }
  return Number(match[1]);
}

export function createSheetsApi(options: {
  spreadsheetId: string;
  tokens: TokenProvider;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}): SheetsApi {
  const fetchImpl = options.fetchImpl ?? fetch;
  const baseUrl = options.baseUrl ?? API_BASE;
  const base = `${baseUrl}/${options.spreadsheetId}`;

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await options.tokens.getToken();
    const response = await fetchImpl(`${base}${path}`, {
      ...init,
      headers: {
        ...(init.headers ?? {}),
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      const body = await response.text();
      throw new SheetsApiError(
        response.status,
        `Google Sheets API ${response.status}: ${body.slice(0, 500)}`,
      );
    }

    if (response.status === 204) return undefined as T;
    const text = await response.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  return {
    async getSpreadsheet() {
      const data = await request<{
        properties?: { title?: string };
        sheets?: Array<{
          properties?: { title?: string; sheetId?: number; index?: number };
        }>;
      }>("/?fields=properties.title,sheets.properties");
      return {
        title: data.properties?.title ?? "",
        sheets: (data.sheets ?? []).map((sheet) => ({
          title: sheet.properties?.title ?? "",
          sheetId: sheet.properties?.sheetId ?? -1,
          index: sheet.properties?.index ?? 0,
        })),
      };
    },

    async getValues(range, readOptions = {}) {
      const render = readOptions.valueRenderOption ?? "UNFORMATTED_VALUE";
      const params = new URLSearchParams({
        majorDimension: "ROWS",
        valueRenderOption: render,
      });
      if (render !== "FORMULA") {
        params.set("dateTimeRenderOption", "SERIAL_NUMBER");
      }
      const data = await request<{ values?: unknown[][] }>(
        `/values/${encodeURIComponent(range)}?${params.toString()}`,
      );
      return data.values ?? [];
    },

    async appendValues(tab, values, appendOptions = {}) {
      const range = appendOptions.range ?? tabRange(tab, "A1");
      const valueInputOption = appendOptions.valueInputOption ?? "USER_ENTERED";
      const data = await request<{
        updates?: { updatedRange?: string; updatedRows?: number };
      }>(
        `/values/${encodeURIComponent(range)}:append?valueInputOption=${valueInputOption}&insertDataOption=INSERT_ROWS&includeValuesInResponse=false`,
        { method: "POST", body: JSON.stringify({ values }) },
      );
      const updatedRange = data.updates?.updatedRange ?? "";
      return {
        updatedRange,
        updatedRows: data.updates?.updatedRows ?? values.length,
        rowNumber: updatedRange ? parseRowNumber(updatedRange) : 0,
      };
    },

    async updateValues(range, values, writeOptions = {}) {
      const valueInputOption = writeOptions.valueInputOption ?? "USER_ENTERED";
      await request(
        `/values/${encodeURIComponent(range)}?valueInputOption=${valueInputOption}`,
        { method: "PUT", body: JSON.stringify({ values }) },
      );
    },

    async clearValues(range) {
      await request(`/values/${encodeURIComponent(range)}:clear`, {
        method: "POST",
        body: JSON.stringify({}),
      });
    },

    async batchUpdate(requests) {
      await request("/:batchUpdate", {
        method: "POST",
        body: JSON.stringify({ requests }),
      });
    },
  };
}

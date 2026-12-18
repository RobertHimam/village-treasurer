import { describe, expect, it } from "vitest";
import { columnLetter, quoteTab, tabRange } from "@/lib/sheets/range";
import { sanitizeCellText, sanitizeRow } from "@/lib/sheets/sanitize";

describe("A1 range quoting (M5)", () => {
  it("quotes tab names that contain spaces", () => {
    expect(quoteTab("KAS RT")).toBe("'KAS RT'");
    expect(tabRange("KAS RT", "A2:F")).toBe("'KAS RT'!A2:F");
    expect(tabRange("KAS 17 AGUSTUS", "E4")).toBe("'KAS 17 AGUSTUS'!E4");
  });

  it("doubles an apostrophe inside a tab name", () => {
    expect(quoteTab("KAS O'BRIEN")).toBe("'KAS O''BRIEN'");
  });

  it("builds column letters", () => {
    expect(columnLetter(0)).toBe("A");
    expect(columnLetter(5)).toBe("F");
    expect(columnLetter(8)).toBe("I");
    expect(columnLetter(25)).toBe("Z");
    expect(columnLetter(26)).toBe("AA");
  });
});

describe("formula-injection sanitisation (T1)", () => {
  it("escapes text that Sheets would treat as a formula", () => {
    expect(sanitizeCellText("=IMPORTXML(A1)")).toBe("'=IMPORTXML(A1)");
    expect(sanitizeCellText("+1")).toBe("'+1");
    expect(sanitizeCellText("-5000")).toBe("'-5000");
    expect(sanitizeCellText("@SUM")).toBe("'@SUM");
    expect(sanitizeCellText("\tcmd")).toBe("'\tcmd");
  });

  it("leaves ordinary text untouched", () => {
    expect(sanitizeCellText("Iuran sampah Desember")).toBe(
      "Iuran sampah Desember",
    );
    expect(sanitizeCellText("Rp 65.000")).toBe("Rp 65.000");
    expect(sanitizeCellText("2026-12-02")).toBe("2026-12-02");
    expect(sanitizeCellText("")).toBe("");
  });

  it("does not double-escape an already escaped value", () => {
    expect(sanitizeCellText("'=SUM(A1)")).toBe("'=SUM(A1)");
  });

  it("sanitises every string cell of a row and leaves numbers alone", () => {
    expect(sanitizeRow(["=1+1", 1000, "biasa", null])).toEqual([
      "'=1+1",
      1000,
      "biasa",
      null,
    ]);
  });
});

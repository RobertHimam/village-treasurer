import { describe, expect, it } from "vitest";
import {
  migrateSaldoColumn,
  migrationExitCode,
} from "@/lib/sheets/migrate";
import { FakeSpreadsheet, type FakeSpreadsheetSeed } from "../helpers/fake-sheets";
import { createHarness, seedSpreadsheet } from "../helpers/sheets-fixture";

const HEADER = ["Tanggal", "Nama Kegiatan", "Pemasukan", "Pengeluaran", "Saldo", "ID"];

function sheetWithGap(): FakeSpreadsheetSeed {
  const seed = seedSpreadsheet();
  seed["KAS RT"] = {
    sheetId: 10,
    rows: [
      HEADER,
      // The array formula in E1 fills the Saldo column in the real sheet.
      ["2026-01-01", "Pindahan", 7246800, 0, 7246800, ""],
      ["2026-01-05", "Kas Januari", 5187000, 0, 12433800, ""],
      [],
      [],
      ["2026-02-01", "Kas Februari", 1000000, 0, 13433800, ""],
    ],
  };
  seed["KAS RT"].rows[0][4] = "=SCAN(0,C2:C1000-LAMBDA(acc,cur,acc+cur))";
  return seed;
}

describe("Saldo migration with a blank row in the middle (Cacat 1)", () => {
  it("keeps the last balance on row 6 instead of shifting it to row 4", async () => {
    const harness = createHarness(new FakeSpreadsheet(sheetWithGap()));

    const result = await migrateSaldoColumn(harness.deps.api, "KAS RT", {
      apply: true,
    });

    expect(result).toMatchObject({ ok: true, status: "migrated", gap: 4 });

    const rows = harness.fake.sheets.get("KAS RT")!.rows;
    expect(rows[0][4]).toBe("Saldo");
    expect(rows[1][4]).toBe(7246800);
    expect(rows[2][4]).toBe(12433800);
    // Rows 4 and 5 stay empty; the final balance stays on row 6.
    expect(rows[3][4]).toBe("");
    expect(rows[4][4]).toBe("");
    expect(rows[5][4]).toBe(13433800);
  });

  it("verifies by row number, so a shifted write would fail", async () => {
    const harness = createHarness(new FakeSpreadsheet(sheetWithGap()));
    await migrateSaldoColumn(harness.deps.api, "KAS RT", { apply: true });

    // The Saldo values are the same numbers as before, on the same rows.
    const rows = harness.fake.sheets.get("KAS RT")!.rows;
    expect(rows.map((row) => row[4])).toEqual([
      "Saldo",
      7246800,
      12433800,
      "",
      "",
      13433800,
    ]);
  });

  it("uses a two-phase write when the array formula blocks the column", async () => {
    const harness = createHarness(new FakeSpreadsheet(sheetWithGap()));
    await migrateSaldoColumn(harness.deps.api, "KAS RT", { apply: true });

    const cleared = harness.fake.calls.some(
      (call) => call.method === "POST" && call.path.includes(":clear"),
    );
    expect(cleared).toBe(true);
  });

  it("does not write in dry-run", async () => {
    const harness = createHarness(new FakeSpreadsheet(sheetWithGap()));
    const result = await migrateSaldoColumn(harness.deps.api, "KAS RT", {
      apply: false,
    });
    expect(result.status).toBe("planned");
    const writes = harness.fake.calls.filter(
      (call) => call.method === "PUT" || call.method === "POST" && call.path.includes(":clear"),
    );
    expect(writes).toHaveLength(0);
  });
});

describe("interrupted migration can be finished (Cacat 2)", () => {
  function interruptedSeed(): FakeSpreadsheetSeed {
    const seed = seedSpreadsheet();
    seed["KAS RT"] = {
      sheetId: 10,
      rows: [
        HEADER,
        ["2026-01-01", "Pindahan", 7246800, 0, "", ""],
        ["2026-01-05", "Kas Januari", 5187000, 0, "", ""],
      ],
    };
    seed["KAS RT"].rows[0][4] = "Saldo";
    return seed;
  }

  it("detects a Saldo header with an empty column and recomputes it", async () => {
    const harness = createHarness(new FakeSpreadsheet(interruptedSeed()));

    const result = await migrateSaldoColumn(harness.deps.api, "KAS RT", {
      apply: true,
    });

    expect(result).toMatchObject({ ok: true, status: "migrated" });
    expect(result.missingRows).toEqual([2, 3]);
    const rows = harness.fake.sheets.get("KAS RT")!.rows;
    expect(rows[1][4]).toBe(7246800);
    expect(rows[2][4]).toBe(12433800);
  });

  it("writes nothing when it is only a dry run", async () => {
    const harness = createHarness(new FakeSpreadsheet(interruptedSeed()));
    const result = await migrateSaldoColumn(harness.deps.api, "KAS RT", {
      apply: false,
    });
    expect(result.status).toBe("planned");
    expect(harness.fake.sheets.get("KAS RT")!.rows[1][4]).toBe("");
  });
});

describe("migration exit code (item 4)", () => {
  it("is 1 when any result failed, 0 otherwise", () => {
    expect(migrationExitCode([])).toBe(0);
    expect(migrationExitCode([{ ok: true }, { ok: true }])).toBe(0);
    expect(migrationExitCode([{ ok: true }, { ok: false }])).toBe(1);
  });

  it("refuses to write when the recomputed figures differ, unless forced", async () => {
    const seed = seedSpreadsheet();
    seed["KAS RT"] = {
      sheetId: 10,
      rows: [
        HEADER,
        ["2026-01-01", "Pindahan", 1000, 0, 999999, ""],
      ],
    };
    const harness = createHarness(new FakeSpreadsheet(seed));

    const result = await migrateSaldoColumn(harness.deps.api, "KAS RT", {
      apply: true,
    });
    expect(result).toMatchObject({ ok: false, status: "mismatch" });
    expect(harness.fake.sheets.get("KAS RT")!.rows[1][4]).toBe(999999);
    expect(migrationExitCode([result])).toBe(1);
  });
});

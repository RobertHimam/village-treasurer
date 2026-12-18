import { describe, expect, it, vi } from "vitest";
import { SheetCache } from "@/lib/sheets/cache";
import type { SheetsApi } from "@/lib/sheets/api";
import {
  KK_CACHE_KEY,
  createHouseholdRepository,
} from "@/lib/sheets/repositories";
import { getPublicDues } from "@/lib/sheets/service";
import { createHarness } from "../helpers/sheets-fixture";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("single-flight read cache across repositories", () => {
  it("coalesces 10 parallel public dues requests into one read per tab", async () => {
    const harness = createHarness();

    const results = await Promise.all(
      Array.from({ length: 10 }, () => getPublicDues(harness.deps, "2026")),
    );

    expect(results).toHaveLength(10);
    for (const range of [
      "'KK'!A2:E",
      "'TARIF'!A2:G",
      "'IURAN'!A2:I",
      "'PENGATURAN'!A2:B",
    ]) {
      const reads = harness.fake.calls.filter(
        (call) => call.method === "GET" && call.range === range,
      );
      expect(reads.length, range).toBe(1);
    }
  });

  it("keeps a read that started before invalidation out of the cache", async () => {
    const gate = deferred<unknown[][]>();
    const getValues = vi
      .fn()
      .mockReturnValueOnce(gate.promise)
      .mockResolvedValueOnce([["id-1", "01", "Budi", "TRUE", ""]]);
    const api = { getValues } as unknown as SheetsApi;
    const cache = new SheetCache();
    const repo = createHouseholdRepository(api, cache);

    const staleRead = repo.list();
    repo.invalidate();
    gate.resolve([["id-old", "99", "Data Lama", "TRUE", ""]]);
    await staleRead;

    expect(cache.get(KK_CACHE_KEY)).toBeNull();

    const fresh = await repo.list();
    expect(fresh.map((kk) => kk.headName)).toEqual(["Budi"]);
    expect(getValues).toHaveBeenCalledTimes(2);
    expect(cache.get(KK_CACHE_KEY)).toEqual(fresh);
  });
});

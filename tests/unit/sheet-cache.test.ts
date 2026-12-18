import { describe, expect, it, vi } from "vitest";
import { SheetCache } from "@/lib/sheets/cache";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("SheetCache single-flight reads", () => {
  it("coalesces 10 concurrent misses for the same key into one loader", async () => {
    const cache = new SheetCache();
    const gate = deferred<string>();
    const loader = vi.fn(() => gate.promise);

    const calls = Array.from({ length: 10 }, () =>
      cache.getOrLoad("tab:KK", loader),
    );
    expect(loader).toHaveBeenCalledTimes(1);

    gate.resolve("rows");
    const results = await Promise.all(calls);
    expect(results.every((value) => value === "rows")).toBe(true);
    expect(loader).toHaveBeenCalledTimes(1);

    // Once warm the loader is not called again.
    await expect(cache.getOrLoad("tab:KK", loader)).resolves.toBe("rows");
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("does not coalesce different keys", async () => {
    const cache = new SheetCache();
    const loader = vi.fn(async (value: string) => value);
    await Promise.all([
      cache.getOrLoad("tab:KK", () => loader("kk")),
      cache.getOrLoad("tab:IURAN", () => loader("iuran")),
    ]);
    expect(loader).toHaveBeenCalledTimes(2);
    expect(cache.get("tab:KK")).toBe("kk");
    expect(cache.get("tab:IURAN")).toBe("iuran");
  });

  it("does not cache a read that started before invalidation", async () => {
    const cache = new SheetCache();
    const stale = deferred<string>();
    const first = cache.getOrLoad("tab:KK", () => stale.promise);
    // A write invalidates the key while the first read is still in flight.
    cache.invalidate("tab:KK");

    stale.resolve("old data");
    await expect(first).resolves.toBe("old data");
    // The old waiter gets its answer, but the cache stays empty.
    expect(cache.get("tab:KK")).toBeNull();

    const fresh = vi.fn(async () => "new data");
    await expect(cache.getOrLoad("tab:KK", fresh)).resolves.toBe("new data");
    expect(fresh).toHaveBeenCalledTimes(1);
    expect(cache.get("tab:KK")).toBe("new data");
  });

  it("starts a new loader for callers arriving after invalidation", async () => {
    const cache = new SheetCache();
    const stale = deferred<string>();
    const fresh = deferred<string>();
    const first = cache.getOrLoad("tab:KK", () => stale.promise);
    cache.invalidate("tab:KK");
    const second = cache.getOrLoad("tab:KK", () => fresh.promise);

    stale.resolve("old data");
    await expect(first).resolves.toBe("old data");
    expect(cache.get("tab:KK")).toBeNull();

    fresh.resolve("new data");
    await expect(second).resolves.toBe("new data");
    expect(cache.get("tab:KK")).toBe("new data");
  });

  it("does not cache a read that started before invalidateAll", async () => {
    const cache = new SheetCache();
    const stale = deferred<string>();
    const read = cache.getOrLoad("tab:KK", () => stale.promise);
    cache.invalidateAll();
    stale.resolve("old data");
    await read;
    expect(cache.get("tab:KK")).toBeNull();
  });

  it("fresh reads bypass the cache and start a new loader", async () => {
    const cache = new SheetCache();
    cache.set("tab:KK", "cached");
    const loader = vi.fn(async () => "fresh");
    await expect(
      cache.getOrLoad("tab:KK", loader, { fresh: true }),
    ).resolves.toBe("fresh");
    expect(loader).toHaveBeenCalledTimes(1);
    expect(cache.get("tab:KK")).toBe("fresh");
  });

  it("clears the in-flight slot after a loader failure so the next call retries", async () => {
    const cache = new SheetCache();
    const failing = vi.fn(async () => {
      throw new Error("boom");
    });
    await expect(cache.getOrLoad("tab:KK", failing)).rejects.toThrow("boom");
    const ok = vi.fn(async () => "ok");
    await expect(cache.getOrLoad("tab:KK", ok)).resolves.toBe("ok");
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it("does not let a slower earlier fresh read overwrite a newer fresh result", async () => {
    const cache = new SheetCache();
    cache.set("tab:KK", "old cached");

    const firstFresh = deferred<string>();
    const secondFresh = deferred<string>();
    const first = cache.getOrLoad("tab:KK", () => firstFresh.promise, {
      fresh: true,
    });
    const second = cache.getOrLoad("tab:KK", () => secondFresh.promise, {
      fresh: true,
    });

    // The newer fresh read finishes first and fills the cache.
    secondFresh.resolve("newer fresh");
    await expect(second).resolves.toBe("newer fresh");
    expect(cache.get("tab:KK")).toBe("newer fresh");

    // The older fresh read finishes later and must not overwrite the cache.
    firstFresh.resolve("older fresh");
    await expect(first).resolves.toBe("older fresh");
    expect(cache.get("tab:KK")).toBe("newer fresh");
  });

  it("does not leave an in-flight slot when a loader throws synchronously", async () => {
    const cache = new SheetCache();
    const throwing = vi.fn(() => {
      throw new Error("sync boom");
    });
    await expect(cache.getOrLoad("tab:KK", throwing)).rejects.toThrow(
      "sync boom",
    );
    expect(throwing).toHaveBeenCalledTimes(1);
    expect(cache.get("tab:KK")).toBeNull();

    const ok = vi.fn(async () => "recovered");
    await expect(cache.getOrLoad("tab:KK", ok)).resolves.toBe("recovered");
    expect(ok).toHaveBeenCalledTimes(1);
    expect(cache.get("tab:KK")).toBe("recovered");
  });
});

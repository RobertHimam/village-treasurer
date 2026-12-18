/**
 * 60-second read cache per tab (ADR 0015). Every write invalidates the tab it
 * touched, so a save is never followed by a stale read.
 *
 * Missing reads are coalesced per key (single-flight), so a burst of concurrent
 * requests triggers one Sheets read. Invalidating a key while a read is in
 * flight bumps its generation: the old read still resolves for callers that
 * already awaited it, but its result is not stored in the cache.
 */

export const DEFAULT_CACHE_TTL_MS = 60_000;

interface Entry {
  value: unknown;
  expiresAt: number;
}

export class SheetCache {
  private store = new Map<string, Entry>();
  private inflight = new Map<string, Promise<unknown>>();
  private generations = new Map<string, number>();
  private epoch = 0;

  constructor(
    private readonly ttlMs: number = DEFAULT_CACHE_TTL_MS,
    private readonly clock: () => number = Date.now,
  ) {}

  private token(key: string): string {
    return `${this.epoch}:${this.generations.get(key) ?? 0}`;
  }

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= this.clock()) {
      this.store.delete(key);
      return null;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T): void {
    this.store.set(key, { value, expiresAt: this.clock() + this.ttlMs });
  }

  invalidate(key: string): void {
    this.store.delete(key);
    this.inflight.delete(key);
    this.generations.set(key, (this.generations.get(key) ?? 0) + 1);
  }

  invalidateAll(): void {
    this.store.clear();
    this.inflight.clear();
    this.epoch += 1;
  }

  /**
   * Return the cached value, or run `loader` once for all concurrent callers of
   * the same key. `fresh: true` skips the cache and starts a new read; any
   * earlier in-flight read for that key can no longer write to the cache.
   */
  async getOrLoad<T>(
    key: string,
    loader: () => Promise<T>,
    options: { fresh?: boolean } = {},
  ): Promise<T> {
    if (options.fresh) {
      this.invalidate(key);
    } else {
      const cached = this.get<T>(key);
      if (cached !== null) return cached;
    }

    const pending = this.inflight.get(key);
    if (pending) return pending as Promise<T>;

    const token = this.token(key);
    let loaded: Promise<T>;
    try {
      loaded = loader();
    } catch (error) {
      return Promise.reject(error);
    }
    const run = loaded.then((value) => {
      if (this.token(key) === token) {
        this.set(key, value);
      }
      return value;
    });
    this.inflight.set(key, run);
    const cleanup = () => {
      if (this.inflight.get(key) === run) this.inflight.delete(key);
    };
    run.then(cleanup, cleanup);
    return run;
  }

  size(): number {
    return this.store.size;
  }
}

/** One cache per server process; survives hot reloads in development. */
export function getSharedCache(): SheetCache {
  const globalRef = globalThis as typeof globalThis & {
    __kasRtSheetCache?: SheetCache;
  };
  if (!globalRef.__kasRtSheetCache) {
    globalRef.__kasRtSheetCache = new SheetCache();
  }
  return globalRef.__kasRtSheetCache;
}

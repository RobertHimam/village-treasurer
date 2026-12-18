import "server-only";

/**
 * Minimal fixed-window rate limiter for login (S3).
 *
 * v1 limit: 5 attempts per 15 minutes per IP and per email. It lives in process
 * memory, so a multi-instance deployment enforces it per instance; that is
 * documented and enough for one RT. Supabase Auth also throttles sign-ins.
 */

export interface RateLimitResult {
  blocked: boolean;
  retryAfterMs: number;
}

export interface RateLimiter {
  check(keys: readonly string[]): RateLimitResult;
  reset(): void;
}

interface Bucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: {
  limit?: number;
  windowMs?: number;
  clock?: () => number;
} = {}): RateLimiter {
  const limit = options.limit ?? 5;
  const windowMs = options.windowMs ?? 15 * 60_000;
  const clock = options.clock ?? Date.now;
  const buckets = new Map<string, Bucket>();

  function prune(now: number) {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  }

  return {
    check(keys) {
      const now = clock();
      if (buckets.size > 1_000) prune(now);

      let blocked = false;
      let retryAfterMs = 0;
      for (const key of keys) {
        const bucket = buckets.get(key);
        if (bucket && bucket.resetAt > now && bucket.count >= limit) {
          blocked = true;
          retryAfterMs = Math.max(retryAfterMs, bucket.resetAt - now);
        }
      }
      if (blocked) return { blocked: true, retryAfterMs };

      for (const key of keys) {
        const bucket = buckets.get(key);
        if (!bucket || bucket.resetAt <= now) {
          buckets.set(key, { count: 1, resetAt: now + windowMs });
        } else {
          bucket.count += 1;
        }
      }
      return { blocked: false, retryAfterMs: 0 };
    },
    reset() {
      buckets.clear();
    },
  };
}

const globalRef = globalThis as typeof globalThis & {
  __kasRtLoginLimiter?: RateLimiter;
};

export function getLoginLimiter(): RateLimiter {
  if (!globalRef.__kasRtLoginLimiter) {
    globalRef.__kasRtLoginLimiter = createRateLimiter();
  }
  return globalRef.__kasRtLoginLimiter;
}

export function formatRetryAfter(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return `${minutes} menit`;
}

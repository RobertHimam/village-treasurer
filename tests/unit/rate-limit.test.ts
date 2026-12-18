import { describe, expect, it } from "vitest";
import { createRateLimiter, formatRetryAfter } from "@/lib/server/rate-limit";

describe("login rate limiter (S3)", () => {
  it("allows 5 attempts then blocks the 6th", () => {
    const limiter = createRateLimiter({ limit: 5, windowMs: 15 * 60_000 });
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      expect(limiter.check(["ip:1.2.3.4", "email:a@b.c"]).blocked).toBe(false);
    }
    const blocked = limiter.check(["ip:1.2.3.4", "email:a@b.c"]);
    expect(blocked.blocked).toBe(true);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
  });

  it("blocks when either the IP or the email bucket is exhausted", () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000 });
    limiter.check(["ip:9.9.9.9", "email:one@x.id"]);
    limiter.check(["ip:9.9.9.9", "email:one@x.id"]);
    expect(
      limiter.check(["ip:9.9.9.9", "email:two@x.id"]).blocked,
    ).toBe(true);
  });

  it("frees the bucket after the window passes", () => {
    let now = 0;
    const limiter = createRateLimiter({
      limit: 1,
      windowMs: 1_000,
      clock: () => now,
    });
    expect(limiter.check(["k"]).blocked).toBe(false);
    expect(limiter.check(["k"]).blocked).toBe(true);
    now = 1_001;
    expect(limiter.check(["k"]).blocked).toBe(false);
  });

  it("formats the retry delay in minutes", () => {
    expect(formatRetryAfter(30_000)).toBe("1 menit");
    expect(formatRetryAfter(10 * 60_000)).toBe("10 menit");
  });
});

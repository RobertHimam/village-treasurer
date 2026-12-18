/**
 * Write lock (Kunci Tulis). One writer at a time, so two devices saving at the
 * same moment cannot interleave read–compute–write (ADR 0015).
 */
import "server-only";
import { LockError } from "@/lib/server/errors";

export interface LockHandle {
  /** Extend the lease while a long operation is still running. */
  renew(): Promise<void>;
  release(): Promise<void>;
}

export interface WriteLock {
  acquire(holder: string, ttlSeconds?: number): Promise<LockHandle>;
}

export const DEFAULT_LOCK_TTL_SECONDS = 30;

/** TTL from the environment, so a slow save does not lose its lease. */
export function lockTtlSeconds(): number {
  const raw = Number(process.env.WRITE_LOCK_TTL_SECONDS);
  if (!Number.isFinite(raw) || raw < 5) return DEFAULT_LOCK_TTL_SECONDS;
  return Math.min(Math.floor(raw), 300);
}

/**
 * In-process serial lock. Allowed only when explicitly requested
 * (`ALLOW_IN_MEMORY_LOCK=true`) or in tests; production must use Supabase (T2).
 */
export function createMemoryLock(
  options: {
    onAcquire?: (holder: string) => void;
    onRelease?: (holder: string) => void;
  } = {},
): WriteLock {
  let tail: Promise<void> = Promise.resolve();
  return {
    async acquire(holder) {
      let releaseCurrent!: () => void;
      const current = new Promise<void>((resolve) => {
        releaseCurrent = resolve;
      });
      const previous = tail;
      tail = previous.then(() => current);
      await previous;
      options.onAcquire?.(holder);
      let released = false;
      return {
        async renew() {
          // A single-process lock cannot expire, so there is nothing to do.
        },
        async release() {
          if (released) return;
          released = true;
          options.onRelease?.(holder);
          releaseCurrent();
        },
      };
    },
  };
}

type RpcClient = {
  rpc: (
    fn: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

/**
 * Supabase-backed lock. `write_lock` holds a single row; acquiring is an atomic
 * conditional UPDATE (the RPC), which is the stateless equivalent of
 * `SELECT ... FOR UPDATE` — a session transaction cannot stay open across
 * serverless requests, so the row itself carries the lease.
 */
export function createSupabaseLock(
  client: RpcClient,
  options: {
    ttlSeconds?: number;
    timeoutMs?: number;
    sleep?: (ms: number) => Promise<void>;
  } = {},
): WriteLock {
  const ttlSeconds = options.ttlSeconds ?? lockTtlSeconds();
  const timeoutMs = options.timeoutMs ?? 8_000;
  const sleep =
    options.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  return {
    async acquire(holder) {
      const deadline = Date.now() + timeoutMs;
      let delay = 100;
      for (;;) {
        const { data, error } = await client.rpc("acquire_write_lock", {
          p_holder: holder,
          p_ttl_seconds: ttlSeconds,
        });
        if (error) {
          throw new LockError(`Gagal mengambil kunci tulis: ${error.message}`);
        }
        if (data === true) {
          let released = false;
          return {
            async renew() {
              if (released) return;
              const result = await client.rpc("renew_write_lock", {
                p_holder: holder,
                p_ttl_seconds: ttlSeconds,
              });
              if (result.error) {
                throw new LockError(
                  `Gagal memperpanjang kunci tulis: ${result.error.message}`,
                );
              }
            },
            async release() {
              if (released) return;
              released = true;
              const result = await client.rpc("release_write_lock", {
                p_holder: holder,
              });
              if (result.error) {
                // A stale lock expires on its own; do not fail the save.
                console.error(
                  "Gagal melepas kunci tulis:",
                  result.error.message,
                );
              }
            },
          };
        }
        if (Date.now() + delay > deadline) {
          throw new LockError();
        }
        await sleep(delay);
        delay = Math.min(delay * 2, 1_000);
      }
    },
  };
}

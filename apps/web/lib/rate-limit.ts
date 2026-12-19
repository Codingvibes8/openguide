export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Seconds until the current window resets (0 when allowed). */
  retryAfterSeconds: number;
}

export interface RateLimiter {
  check(key: string, now?: number): RateLimitResult;
}

export interface RateLimiterOptions {
  /** Maximum requests allowed per key per window. */
  limit: number;
  /** Window length in milliseconds. Defaults to one minute. */
  windowMs?: number;
  /** Upper bound on tracked keys before stale entries are pruned. */
  maxKeys?: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Small in-memory fixed-window limiter. Good enough for a self-hosted,
 * single-instance deployment; swap for Redis when scaling horizontally.
 */
export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const limit = Math.max(1, Math.floor(options.limit));
  const windowMs = Math.max(1000, Math.floor(options.windowMs ?? 60_000));
  const maxKeys = Math.max(100, Math.floor(options.maxKeys ?? 10_000));
  const buckets = new Map<string, Bucket>();

  const prune = (now: number): void => {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
    // If still over budget after removing expired entries, evict the oldest
    // insertion-ordered keys so memory stays bounded under a key flood.
    while (buckets.size > maxKeys) {
      const oldest = buckets.keys().next().value;
      if (oldest === undefined) break;
      buckets.delete(oldest);
    }
  };

  return {
    check(key: string, now: number = Date.now()): RateLimitResult {
      if (buckets.size >= maxKeys) prune(now);
      let bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= now) {
        bucket = { count: 0, resetAt: now + windowMs };
        buckets.set(key, bucket);
      }
      if (bucket.count >= limit) {
        return {
          allowed: false,
          limit,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
        };
      }
      bucket.count += 1;
      return {
        allowed: true,
        limit,
        remaining: Math.max(0, limit - bucket.count),
        retryAfterSeconds: 0,
      };
    },
  };
}

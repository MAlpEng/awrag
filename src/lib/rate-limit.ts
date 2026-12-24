import { randomUUID, timingSafeEqual } from 'crypto';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

export interface RateLimiterOptions {
  limit: number;
  windowMs?: number;
  maxEntries?: number;
}

interface Bucket {
  count: number;
  windowStart: number;
}

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_ENTRIES = 5000;

/**
 * Fixed-window limiter keyed by id. The window starts with the first call of a
 * key, so no background timer is needed and idle keys expire on their next use.
 */
export function createRateLimiter(options: RateLimiterOptions): {
  check(keyId: string, now?: number): RateLimitResult;
  size(): number;
} {
  const { limit } = options;
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const buckets = new Map<string, Bucket>();

  // Sweep only when the map is actually full during insert; iterating on every
  // call would make cost grow with the number of tracked keys.
  const sweepExpired = (now: number): void => {
    buckets.forEach((bucket, key) => {
      if (now - bucket.windowStart >= windowMs) buckets.delete(key);
    });
  };

  return {
    check(keyId: string, now: number = Date.now()): RateLimitResult {
      if (limit <= 0) {
        return { allowed: true, remaining: 0, retryAfterMs: 0 };
      }

      let bucket = buckets.get(keyId);

      if (!bucket) {
        if (buckets.size >= maxEntries) {
          sweepExpired(now);
          // Still full: evict oldest in insertion order until there is room.
          while (buckets.size >= maxEntries) {
            const oldest = buckets.keys().next();
            if (oldest.done) break;
            buckets.delete(oldest.value);
          }
        }
        bucket = { count: 0, windowStart: now };
        buckets.set(keyId, bucket);
      } else if (now - bucket.windowStart >= windowMs) {
        bucket.count = 0;
        bucket.windowStart = now;
      }

      bucket.count += 1;

      if (bucket.count > limit) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterMs: Math.max(0, bucket.windowStart + windowMs - now),
        };
      }

      return {
        allowed: true,
        remaining: Math.max(0, limit - bucket.count),
        retryAfterMs: 0,
      };
    },

    size(): number {
      return buckets.size;
    },
  };
}

export const API_RATE_LIMIT_ENV = 'API_RATE_LIMIT_PER_MIN';
export const API_RATE_LIMIT_DEFAULT = 60;

/** Limit from the env: missing/invalid -> 60, 0 -> off, otherwise the number. */
export function readApiRateLimit(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env[API_RATE_LIMIT_ENV];
  if (raw === undefined || raw.trim() === '') return API_RATE_LIMIT_DEFAULT;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return API_RATE_LIMIT_DEFAULT;
  return parsed;
}

let sharedLimiterLimit = readApiRateLimit();
let sharedLimiter = createRateLimiter({ limit: sharedLimiterLimit });

/**
 * Process-wide limiter shared by all API routes, one window per API key.
 * The limit is re-read on every call: changing the env takes effect without a
 * restart, and recreating the limiter is far cheaper than invalidation logic.
 */
export function checkApiKeyRateLimit(keyId: string, now?: number): RateLimitResult {
  const limit = readApiRateLimit();
  if (limit !== sharedLimiterLimit) {
    sharedLimiterLimit = limit;
    sharedLimiter = createRateLimiter({ limit });
  }
  return sharedLimiter.check(keyId, now);
}

/**
 * Process-unique marker for internal calls (MCP -> REST on the same instance).
 * Generated at module load and never exposed, so external callers cannot guess
 * it. The header value "1" would be forgeable: nginx passes the client's
 * `Host` through via `proxy_set_header Host $host`, and no peer address is
 * available inside a route handler, so neither can prove loopback origin.
 */
export const INTERNAL_CALL_HEADER = 'x-awrag-internal-call';
export const INTERNAL_CALL_TOKEN: string = randomUUID();

const safeEqual = (a: string, b: string): boolean => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
};

/** True when the request carries our token (constant-time comparison). */
export function isInternalCall(request: {
  headers: { get(name: string): string | null };
}): boolean {
  const value = request.headers.get(INTERNAL_CALL_HEADER);
  if (!value) return false;
  return safeEqual(value, INTERNAL_CALL_TOKEN);
}

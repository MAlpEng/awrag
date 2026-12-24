import { NextResponse } from 'next/server';

const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 10;

interface RateLimitEntry {
  timestamps: number[];
}

const rateLimitStore = new Map<string, RateLimitEntry>();

function cleanupOldEntries(): void {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS * 2;

  for (const [key, entry] of rateLimitStore.entries()) {
    entry.timestamps = entry.timestamps.filter(ts => ts > cutoff);

    if (entry.timestamps.length === 0) {
      rateLimitStore.delete(key);
    }
  }
}

setInterval(cleanupOldEntries, 5 * 60 * 1000);

export function checkRateLimit(identifier: string): { allowed: boolean; retryAfter?: number } {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;

  let entry = rateLimitStore.get(identifier);

  if (!entry) {
    entry = { timestamps: [] };
    rateLimitStore.set(identifier, entry);
  }

  entry.timestamps = entry.timestamps.filter(ts => ts > windowStart);

  if (entry.timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    const oldestTimestamp = entry.timestamps[0];
    const retryAfter = Math.ceil((oldestTimestamp + RATE_LIMIT_WINDOW_MS - now) / 1000);

    return { allowed: false, retryAfter };
  }

  entry.timestamps.push(now);

  return { allowed: true };
}

export function rateLimitResponse(retryAfter: number): NextResponse {
  return NextResponse.json(
    {
      error: 'rate_limit_exceeded',
      error_description: `Too many requests. Please try again in ${retryAfter} seconds.`
    },
    {
      status: 429,
      headers: {
        'Retry-After': retryAfter.toString(),
        'X-RateLimit-Limit': MAX_REQUESTS_PER_WINDOW.toString(),
        'X-RateLimit-Window': (RATE_LIMIT_WINDOW_MS / 1000).toString()
      }
    }
  );
}

export function getRateLimitIdentifier(request: Request): string {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim()
    || request.headers.get('x-real-ip')
    || 'unknown';

  return `oauth:${ip}`;
}

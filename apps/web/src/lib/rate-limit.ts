import type { NextRequest } from "next/server";

interface BucketEntry {
  hits: number[];
}

const buckets = new Map<string, BucketEntry>();

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const real = req.headers.get("x-real-ip")?.trim();
  return real || "local";
}

/**
 * In-memory sliding-window rate limiter scoped by key.
 * Returns `{ allowed: true }` or `{ allowed: false, retryAfterSecs }`.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; retryAfterSecs: number } {
  const now = Date.now();
  const entry = buckets.get(key) ?? { hits: [] };
  entry.hits = entry.hits.filter((ts) => now - ts < windowMs);

  if (entry.hits.length >= limit) {
    const oldest = entry.hits[0] ?? now;
    const retryAfterSecs = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    buckets.set(key, entry);
    return { allowed: false, retryAfterSecs };
  }

  entry.hits.push(now);
  buckets.set(key, entry);

  if (buckets.size > 500) {
    for (const [k, v] of buckets.entries()) {
      if (v.hits.every((ts) => now - ts >= windowMs)) buckets.delete(k);
    }
  }
  return { allowed: true, retryAfterSecs: 0 };
}

/**
 * Fixed-window in-memory rate limiter.
 *
 * Limitation (documented in README): state is per server instance. On a
 * multi-instance / serverless deployment, put a shared limiter (e.g. Redis,
 * Upstash, or an edge WAF rule) in front of the expensive endpoints.
 */
export interface RateLimitRule {
  /** Max requests per window. */
  limit: number;
  windowMs: number;
}

export const RATE_LIMITS = {
  /** Live on-chain reads (quotes, availability). */
  quote: { limit: 30, windowMs: 60_000 },
  /** Opportunity scans fan out to many RPC calls. */
  scan: { limit: 6, windowMs: 60_000 },
  simulate: { limit: 12, windowMs: 60_000 },
  prepare: { limit: 10, windowMs: 60_000 },
  write: { limit: 60, windowMs: 60_000 },
  read: { limit: 120, windowMs: 60_000 },
  auth: { limit: 10, windowMs: 60_000 },
  /** Coarse per-IP ceiling applied before authentication on signed-in routes. */
  preAuth: { limit: 300, windowMs: 60_000 },
} satisfies Record<string, RateLimitRule>;

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
let lastSweep = 0;

interface RateLimitResult {
  ok: boolean;
  remaining: number;
  resetAt: number;
}

export function checkRateLimit(key: string, rule: RateLimitRule, now = Date.now()): RateLimitResult {
  if (now - lastSweep > 60_000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    lastSweep = now;
  }
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    const fresh = { count: 1, resetAt: now + rule.windowMs };
    buckets.set(key, fresh);
    return { ok: true, remaining: rule.limit - 1, resetAt: fresh.resetAt };
  }
  if (b.count >= rule.limit) return { ok: false, remaining: 0, resetAt: b.resetAt };
  b.count++;
  return { ok: true, remaining: rule.limit - b.count, resetAt: b.resetAt };
}


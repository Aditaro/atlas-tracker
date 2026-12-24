/**
 * In-memory rate limiter for the login endpoint.
 *
 * Deliberately simple: this app runs as a single container for a single
 * person, so a shared store would be machinery without a purpose. The
 * trade-off is that counters reset when the process restarts — acceptable
 * here, and worth revisiting only if this ever runs more than one instance.
 *
 * bcrypt at cost 12 already makes each guess expensive; this stops someone
 * from parallelising them.
 */

type Bucket = { count: number; firstAttempt: number; blockedUntil: number };

const buckets = new Map<string, Bucket>();

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;
const BLOCK_MS = 15 * 60 * 1000;
/** Stops the map growing without bound if someone sprays random addresses. */
const MAX_TRACKED = 5_000;

export type RateLimitResult =
  | { allowed: true; remaining: number }
  | { allowed: false; retryAfterSeconds: number };

export function checkRateLimit(key: string, now = Date.now()): RateLimitResult {
  const bucket = buckets.get(key);

  if (bucket && bucket.blockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((bucket.blockedUntil - now) / 1000),
    };
  }

  if (!bucket || now - bucket.firstAttempt > WINDOW_MS) {
    if (buckets.size >= MAX_TRACKED) evictOldest(now);
    buckets.set(key, { count: 1, firstAttempt: now, blockedUntil: 0 });
    return { allowed: true, remaining: MAX_ATTEMPTS - 1 };
  }

  bucket.count += 1;

  if (bucket.count > MAX_ATTEMPTS) {
    bucket.blockedUntil = now + BLOCK_MS;
    return { allowed: false, retryAfterSeconds: Math.ceil(BLOCK_MS / 1000) };
  }

  return { allowed: true, remaining: MAX_ATTEMPTS - bucket.count };
}

/** Called after a correct password so a successful login clears the count. */
export function clearRateLimit(key: string) {
  buckets.delete(key);
}

function evictOldest(now: number) {
  for (const [key, bucket] of buckets) {
    if (now - bucket.firstAttempt > WINDOW_MS && bucket.blockedUntil < now) {
      buckets.delete(key);
    }
  }
  // Still full of live entries — drop the oldest so we never grow unbounded.
  if (buckets.size >= MAX_TRACKED) {
    const oldest = [...buckets.entries()].sort(
      (a, b) => a[1].firstAttempt - b[1].firstAttempt,
    )[0];
    if (oldest) buckets.delete(oldest[0]);
  }
}

/** Tests only. */
export function __resetRateLimits() {
  buckets.clear();
}

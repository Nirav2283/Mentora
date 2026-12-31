interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining?: number;
}

const MAX_MEMORY_ENTRIES = 10000;

const globalForRateLimit = globalThis as unknown as {
  rateLimitStore?: Map<string, RateLimitEntry>;
  __rateLimitDbWarned?: boolean;
};

const store =
  globalForRateLimit.rateLimitStore ?? new Map<string, RateLimitEntry>();

if (!globalForRateLimit.rateLimitStore) {
  globalForRateLimit.rateLimitStore = store;
}

function pruneExpiredMemoryEntries(now: number) {
  if (store.size < MAX_MEMORY_ENTRIES) return;
  for (const [k, v] of store.entries()) {
    if (v.resetAt <= now) store.delete(k);
  }
  if (store.size >= MAX_MEMORY_ENTRIES) {
    const firstKey = store.keys().next().value;
    if (firstKey) store.delete(firstKey);
  }
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim().slice(0, 64);
  }
  return (req.headers.get("x-real-ip") || "unknown").trim().slice(0, 64);
}

/**
 * Synchronous in-memory limiter (kept for compatibility and unit tests).
 * For multi-instance / Vercel production routes, prefer checkDistributedRateLimit().
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const existing = store.get(key);

  if (!existing || existing.resetAt <= now) {
    pruneExpiredMemoryEntries(now);
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0, remaining: Math.max(0, limit - 1) };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      remaining: 0,
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, limit - existing.count),
  };
}

/**
 * Distributed rate limiter backed by PostgreSQL ("RateLimitBuckets" table)
 * using an atomic UPSERT — works consistently across all Vercel serverless instances
 * without extra external dependencies like Redis.
 * Falls back safely to in-memory limiting if the migration has not been run yet.
 */
export async function checkDistributedRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  const safeKey = key.slice(0, 180);
  const nowMs = Date.now();
  const nowDate = new Date(nowMs);
  const resetAtDate = new Date(nowMs + windowMs);

  try {
    const { prisma } = await import("@/app/lib/prisma");
    const rows = await prisma.$queryRaw<Array<{ Count: number; ResetAt: Date }>>`
      INSERT INTO "RateLimitBuckets" ("Key", "Count", "ResetAt", "UpdatedAt")
      VALUES (${safeKey}, 1, ${resetAtDate}, ${nowDate})
      ON CONFLICT ("Key") DO UPDATE SET
        "Count" = CASE
          WHEN "RateLimitBuckets"."ResetAt" <= ${nowDate} THEN 1
          ELSE "RateLimitBuckets"."Count" + 1
        END,
        "ResetAt" = CASE
          WHEN "RateLimitBuckets"."ResetAt" <= ${nowDate} THEN ${resetAtDate}
          ELSE "RateLimitBuckets"."ResetAt"
        END,
        "UpdatedAt" = ${nowDate}
      RETURNING "Count", "ResetAt"
    `;

    const row = rows[0];
    if (!row) {
      return checkRateLimit(safeKey, limit, windowMs);
    }

    const currentCount = Number(row.Count);
    const resetMs = new Date(row.ResetAt).getTime();

    if (currentCount > limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((resetMs - nowMs) / 1000)),
        remaining: 0,
      };
    }

    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, limit - currentCount),
    };
  } catch {
    if (!globalForRateLimit.__rateLimitDbWarned) {
      globalForRateLimit.__rateLimitDbWarned = true;
      console.warn(
        "[rateLimit] Falling back to in-memory limiter (apply RateLimitBuckets migration for distributed enforcement)."
      );
    }
    return checkRateLimit(safeKey, limit, windowMs);
  }
}

/**
 * Shared-campus-IP-safe limiter: applies a tighter per-account limit AND a much higher
 * per-IP network ceiling so one student hitting their limit never locks out classmates
 * behind the same university NAT IP.
 */
export async function checkAccountAndIpRateLimit({
  scope,
  accountKey,
  ip,
  accountLimit,
  ipLimit,
  windowMs,
}: {
  scope: string;
  accountKey: string;
  ip: string;
  accountLimit: number;
  ipLimit: number;
  windowMs: number;
}): Promise<RateLimitResult & { limitedBy?: "ACCOUNT" | "IP" }> {
  const normalizedAccount = accountKey.trim().toLowerCase().slice(0, 120);
  const ipRes = await checkDistributedRateLimit(
    `${scope}:ip:${ip}`,
    ipLimit,
    windowMs
  );
  if (!ipRes.allowed) {
    return { ...ipRes, limitedBy: "IP" };
  }

  const accRes = await checkDistributedRateLimit(
    `${scope}:acct:${normalizedAccount}`,
    accountLimit,
    windowMs
  );
  if (!accRes.allowed) {
    return { ...accRes, limitedBy: "ACCOUNT" };
  }

  return accRes;
}

/**
 * Test helper to clear the in-memory store in isolated tests.
 */
export function __resetInMemoryRateLimitForTests() {
  store.clear();
}

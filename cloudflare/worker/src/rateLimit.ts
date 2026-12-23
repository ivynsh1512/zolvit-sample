import type { Env } from "./security";

const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

export async function checkRateLimit(
  request: Request,
  env: Env,
  limit = 120,
  windowSeconds = 60
): Promise<{ allowed: boolean; remaining: number }> {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const url = new URL(request.url);
  const routeGroup = url.pathname.split("/")[2] || "root";
  const isSensitive = routeGroup === "auth" || routeGroup === "payments";
  const cap = isSensitive ? Math.min(limit, 30) : limit;
  const key = `rl:${ip}:${routeGroup}`;
  const now = Math.floor(Date.now() / 1000);

  if (env.ZOLVIT_CACHE) {
    const raw = await env.ZOLVIT_CACHE.get(key);
    const current = raw ? parseInt(raw, 10) : 0;
    if (current >= cap) {
      return { allowed: false, remaining: 0 };
    }
    await env.ZOLVIT_CACHE.put(key, String(current + 1), { expirationTtl: windowSeconds });
    return { allowed: true, remaining: cap - (current + 1) };
  }

  const bucket = memoryBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    memoryBuckets.set(key, { count: 1, resetAt: now + windowSeconds });
    return { allowed: true, remaining: cap - 1 };
  }
  if (bucket.count >= cap) {
    return { allowed: false, remaining: 0 };
  }
  bucket.count += 1;
  return { allowed: true, remaining: cap - bucket.count };
}

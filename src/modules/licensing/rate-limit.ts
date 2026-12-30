const buckets = new Map<string, number[]>();

/**
 * Sliding-window in-memory rate limiter for auth and licensing endpoints.
 * For multi-instance hosted deployments, back this with Redis or SQL.
 */
export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

  if (existing.length >= maxRequests) {
    buckets.set(key, existing);
    return false;
  }

  existing.push(now);
  buckets.set(key, existing);
  return true;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "local";
}

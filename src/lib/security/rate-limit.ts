interface RateLimitEntry {
  timestamps: number[];
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * In-memory sliding-window rate limiter designed for single-node localhost clinic deployments.
 */
export class InMemoryRateLimiter {
  private readonly store = new Map<string, RateLimitEntry>();

  constructor(
    private readonly maxAttempts: number,
    private readonly windowMs: number,
  ) {}

  check(key: string, nowMs = Date.now()): RateLimitResult {
    const cutoff = nowMs - this.windowMs;
    const entry = this.store.get(key);
    const active = (entry?.timestamps ?? []).filter((t) => t > cutoff);

    if (active.length >= this.maxAttempts) {
      const oldest = active[0] ?? nowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.store.set(key, { timestamps: active });
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    return { allowed: true, remaining: this.maxAttempts - active.length, retryAfterSeconds: 0 };
  }

  consume(key: string, nowMs = Date.now()): RateLimitResult {
    const checkResult = this.check(key, nowMs);
    if (!checkResult.allowed) return checkResult;

    const cutoff = nowMs - this.windowMs;
    const existing = this.store.get(key)?.timestamps.filter((t) => t > cutoff) ?? [];
    existing.push(nowMs);
    this.store.set(key, { timestamps: existing });
    return {
      allowed: true,
      remaining: Math.max(0, this.maxAttempts - existing.length),
      retryAfterSeconds: 0,
    };
  }

  reset(key: string): void {
    this.store.delete(key);
  }
}

export const loginRateLimiter = new InMemoryRateLimiter(5, 15 * 60 * 1000);

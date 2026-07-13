import { getRedis } from "./redis";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfter?: number;
}

export async function checkRateLimit(
  apiKeyId: string,
  limitRpm: number,
): Promise<RateLimitResult> {
  const redis = getRedis();
  const window = Math.floor(Date.now() / 60000);
  const key = `ratelimit:${apiKeyId}:${window}`;

  try {
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, 60);
    }

    const remaining = Math.max(0, limitRpm - count);
    const secondsIntoMinute = Math.floor((Date.now() / 1000) % 60);

    return {
      allowed: count <= limitRpm,
      remaining,
      retryAfter: count > limitRpm ? 60 - secondsIntoMinute : undefined,
    };
  } catch {
    return { allowed: true, remaining: limitRpm };
  }
}

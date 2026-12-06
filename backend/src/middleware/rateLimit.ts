import type { Request, RequestHandler } from "express";

export interface RateLimitOptions {
  max: number;
  windowMs: number;
  maxEntries?: number;
  now?: () => number;
  key?: (request: Request) => string;
}

export interface RateLimiter {
  middleware: RequestHandler;
  size: () => number;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: RateLimitOptions): RateLimiter {
  const entries = new Map<string, RateLimitEntry>();
  const maxEntries = options.maxEntries ?? 10_000;
  const now = options.now ?? Date.now;
  const key =
    options.key ??
    ((request: Request) =>
      request.ip ?? request.socket.remoteAddress ?? "unknown");

  function purge(current: number): void {
    for (const [entryKey, entry] of entries) {
      if (entry.resetAt <= current) {
        entries.delete(entryKey);
      }
    }
  }

  const middleware: RequestHandler = (request, response, next) => {
    const current = now();
    const entryKey = key(request);
    let entry = entries.get(entryKey);

    if (entry === undefined || entry.resetAt <= current) {
      entry = { count: 0, resetAt: current + options.windowMs };
      entries.set(entryKey, entry);
      purge(current);
      while (entries.size > maxEntries) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) {
          break;
        }
        entries.delete(oldest);
      }
    }

    if (entry.count >= options.max) {
      const retryAfter = Math.max(
        1,
        Math.ceil((entry.resetAt - current) / 1000),
      );
      response.setHeader("Retry-After", String(retryAfter));
      response.status(429).json({ ok: false, error: "rate_limited" });
      return;
    }

    entry.count += 1;
    next();
  };

  return {
    middleware,
    size: () => entries.size,
  };
}

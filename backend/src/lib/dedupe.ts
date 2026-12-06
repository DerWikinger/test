export interface RequestDeduplicator {
  has: (requestId: string, now?: number) => boolean;
  add: (requestId: string, now?: number) => void;
}

export interface DedupeOptions {
  ttlMs: number;
  maxEntries?: number;
  now?: () => number;
}

export function createRequestDeduplicator(
  options: DedupeOptions,
): RequestDeduplicator {
  const entries = new Map<string, number>();
  const maxEntries = options.maxEntries ?? 1000;
  const now = options.now ?? Date.now;

  function purge(current: number): void {
    for (const [requestId, expiresAt] of entries) {
      if (expiresAt <= current) {
        entries.delete(requestId);
      }
    }
  }

  return {
    has(requestId, at = now()) {
      purge(at);
      const expiresAt = entries.get(requestId);
      return expiresAt !== undefined && expiresAt > at;
    },
    add(requestId, at = now()) {
      purge(at);
      entries.set(requestId, at + options.ttlMs);
      while (entries.size > maxEntries) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) {
          break;
        }
        entries.delete(oldest);
      }
    },
  };
}

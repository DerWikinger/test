import express from "express";
import type { Express } from "express";
import type Database from "better-sqlite3";
import { createRequestDeduplicator } from "./lib/dedupe.ts";
import { apiErrorHandler } from "./middleware/errorHandler.ts";
import { createRateLimiter } from "./middleware/rateLimit.ts";
import {
  postOnly,
  requireJson,
  securityHeaders,
} from "./middleware/security.ts";
import { createApiRouter } from "./routes/index.ts";

export interface AppOptions {
  dedupeTtlMs?: number;
  dedupeMaxEntries?: number;
  now?: () => number;
  rateLimit?: {
    max: number;
    windowMs: number;
    maxEntries?: number;
  };
}

export function createApp(
  db: Database.Database,
  options: AppOptions = {},
): Express {
  const app = express();
  app.disable("x-powered-by");

  const dedupe = createRequestDeduplicator({
    ttlMs: options.dedupeTtlMs ?? 10 * 60 * 1000,
    maxEntries: options.dedupeMaxEntries ?? 1000,
    now: options.now,
  });

  const limiter = createRateLimiter({
    max: options.rateLimit?.max ?? 5,
    windowMs: options.rateLimit?.windowMs ?? 10 * 60 * 1000,
    maxEntries: options.rateLimit?.maxEntries ?? 10_000,
    now: options.now,
  });

  app.use(securityHeaders);
  app.use("/api/leads", postOnly(limiter.middleware));
  app.use("/api/leads", postOnly(requireJson));
  app.use(
    "/api",
    express.json({ limit: "16kb", type: "application/json" }),
  );
  app.use("/api", createApiRouter({ db, dedupe }));
  app.use(apiErrorHandler);

  return app;
}

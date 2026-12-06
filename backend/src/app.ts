import express from "express";
import type { Express } from "express";
import type Database from "better-sqlite3";
import { createRequestDeduplicator } from "./lib/dedupe.ts";
import { createApiRouter } from "./routes/index.ts";

export interface AppOptions {
  dedupeTtlMs?: number;
  dedupeMaxEntries?: number;
  now?: () => number;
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

  app.use(
    "/api",
    express.json({ limit: "16kb", type: "application/json" }),
  );
  app.use("/api", createApiRouter({ db, dedupe }));

  return app;
}

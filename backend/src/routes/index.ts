import express from "express";
import type { Router } from "express";
import type Database from "better-sqlite3";
import type { RequestDeduplicator } from "../lib/dedupe.ts";
import { createHealthRouter } from "./health.ts";
import { createLeadsRouter } from "./leads.ts";

export interface ApiDeps {
  db: Database.Database;
  dedupe: RequestDeduplicator;
}

export function createApiRouter({ db, dedupe }: ApiDeps): Router {
  const router = express.Router();

  router.use(createHealthRouter(db));
  router.use(createLeadsRouter({ db, dedupe }));
  router.use((_request, response) => {
    response.status(404).json({ ok: false, error: "not_found" });
  });

  return router;
}

import express from "express";
import type { Router } from "express";
import type Database from "better-sqlite3";

export function createHealthRouter(db: Database.Database): Router {
  const router = express.Router();

  router.get("/health", (_request, response) => {
    try {
      db.prepare("SELECT 1").get();
      response.json({ status: "ok" });
    } catch {
      response.status(500).json({ ok: false, error: "internal_error" });
    }
  });

  return router;
}

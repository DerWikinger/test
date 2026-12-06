import express from "express";
import type { Router } from "express";
import type Database from "better-sqlite3";
import { insertLead } from "../db/index.ts";
import type { RequestDeduplicator } from "../lib/dedupe.ts";
import {
  isHoneypotFilled,
  validateLeadInput,
} from "../validation/lead.ts";

export interface LeadsDeps {
  db: Database.Database;
  dedupe: RequestDeduplicator;
}

export function createLeadsRouter({ db, dedupe }: LeadsDeps): Router {
  const router = express.Router();

  router.post("/leads", (request, response) => {
    if (isHoneypotFilled(request.body)) {
      response.status(201).json({ ok: true });
      return;
    }

    const result = validateLeadInput(request.body);
    if (!result.ok) {
      response.status(400).json({ ok: false, errors: result.errors });
      return;
    }

    const { requestId, ...lead } = result.value;
    if (requestId !== undefined && dedupe.has(requestId)) {
      response.status(201).json({ ok: true });
      return;
    }

    try {
      insertLead(db, lead);
      if (requestId !== undefined) {
        dedupe.add(requestId);
      }
      response.status(201).json({ ok: true });
    } catch {
      response.status(500).json({ ok: false, error: "internal_error" });
    }
  });

  return router;
}

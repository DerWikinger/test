import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  countLeads,
  initializeSchema,
  insertLead,
  listLeads,
  openDb,
} from "../src/db/index.ts";

test("schema initialization is idempotent", () => {
  const db = openDb(":memory:");
  initializeSchema(db);
  initializeSchema(db);
  assert.equal(countLeads(db), 0);
  db.close();
});

test("insertLead persists normalized values and an ISO timestamp", () => {
  const db = openDb(":memory:");
  const id = insertLead(db, {
    name: "Анна",
    email: "anna@example.com",
    message: "Здравствуйте",
  });
  assert.equal(typeof id, "number");
  assert.ok(id > 0);
  assert.equal(countLeads(db), 1);

  const rows = listLeads(db);
  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.ok(row);
  assert.equal(row.name, "Анна");
  assert.equal(row.email, "anna@example.com");
  assert.equal(row.message, "Здравствуйте");
  assert.match(row.createdAt, /^\d{4}-\d{2}-\d{2}T/);
  db.close();
});

test("file database survives close and reopen", () => {
  const dir = mkdtempSync(join(tmpdir(), "landing-db-"));
  const file = join(dir, "leads.db");

  const first = openDb(file);
  insertLead(first, {
    name: "Иван",
    email: "ivan@example.com",
    message: "",
  });
  first.close();

  const second = openDb(file);
  assert.equal(countLeads(second), 1);
  second.close();

  rmSync(dir, { recursive: true, force: true });
});

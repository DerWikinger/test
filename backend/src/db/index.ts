import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

export interface LeadInput {
  name: string;
  email: string;
  message: string;
}

export interface LeadRecord {
  id: number;
  name: string;
  email: string;
  message: string;
  createdAt: string;
}

const schemaSql = fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8");

export function openDb(databasePath: string): Database.Database {
  if (databasePath !== ":memory:") {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  }

  const db = new Database(databasePath);
  if (databasePath !== ":memory:") {
    db.pragma("journal_mode = WAL");
  }
  db.pragma("busy_timeout = 5000");
  initializeSchema(db);
  return db;
}

export function initializeSchema(db: Database.Database): void {
  const version = db.pragma("user_version", { simple: true }) as number;
  if (version < 1) {
    db.exec(schemaSql);
    db.pragma("user_version = 1");
  }
}

export function insertLead(db: Database.Database, input: LeadInput): number {
  const createdAt = new Date().toISOString();
  const result = db
    .prepare(
      "INSERT INTO leads (name, email, message, created_at) VALUES (?, ?, ?, ?)",
    )
    .run(input.name, input.email, input.message, createdAt);
  return Number(result.lastInsertRowid);
}

export function countLeads(db: Database.Database): number {
  const row = db.prepare("SELECT COUNT(*) AS count FROM leads").get() as {
    count: number;
  };
  return row.count;
}

export function listLeads(db: Database.Database): LeadRecord[] {
  return db
    .prepare(
      "SELECT id, name, email, message, created_at AS createdAt FROM leads ORDER BY id ASC",
    )
    .all() as LeadRecord[];
}

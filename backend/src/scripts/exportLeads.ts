import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type Database from "better-sqlite3";
import { loadConfig } from "../config.ts";
import { openDb } from "../db/index.ts";

interface ExportRow {
  id: number;
  name: string;
  email: string;
  message: string;
  createdAt: string;
}

export interface ExportResult {
  path: string;
  count: number;
}

const FORMULA_PREFIX = /^\s*[=+\-@\t\r]/;
const CSV_SPECIAL = /[",\r\n]/;

export function escapeCsvValue(value: string): string {
  let escaped = value;
  if (FORMULA_PREFIX.test(escaped)) {
    escaped = `'${escaped}`;
  }
  if (CSV_SPECIAL.test(escaped)) {
    escaped = `"${escaped.replace(/"/g, '""')}"`;
  }
  return escaped;
}

export function toCsvRow(values: string[]): string {
  return values.map(escapeCsvValue).join(",");
}

export function defaultExportPath(
  exportDir: string,
  now: Date = new Date(),
): string {
  const date = now.toISOString().slice(0, 10);
  return path.join(exportDir, `leads-${date}.csv`);
}

export function exportLeadsCsv(
  db: Database.Database,
  outputPath: string,
): ExportResult {
  const rows = db
    .prepare(
      "SELECT id, name, email, message, created_at AS createdAt FROM leads ORDER BY id ASC",
    )
    .all() as ExportRow[];

  const lines = ["id,name,email,message,createdAt"];
  for (const row of rows) {
    lines.push(
      toCsvRow([
        String(row.id),
        row.name,
        row.email,
        row.message,
        row.createdAt,
      ]),
    );
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `﻿${lines.join("\r\n")}\r\n`, "utf8");

  return { path: outputPath, count: rows.length };
}

function runCli(): void {
  const config = loadConfig();
  const db = openDb(config.databasePath);
  try {
    const result = exportLeadsCsv(db, defaultExportPath(config.exportDir));
    console.log(
      `Экспортировано заявок: ${result.count}. Файл: ${result.path}`,
    );
  } finally {
    db.close();
  }
}

const isMain =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  runCli();
}

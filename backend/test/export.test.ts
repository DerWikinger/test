import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { insertLead, openDb } from "../src/db/index.ts";
import {
  defaultExportPath,
  escapeCsvValue,
  exportLeadsCsv,
  toCsvRow,
} from "../src/scripts/exportLeads.ts";

test("escapes commas, quotes, newlines, and spreadsheet formulas", () => {
  assert.equal(escapeCsvValue("plain"), "plain");
  assert.equal(escapeCsvValue("a,b"), '"a,b"');
  assert.equal(escapeCsvValue('a"b'), '"a""b"');
  assert.equal(escapeCsvValue("a\nb"), '"a\nb"');
  assert.equal(escapeCsvValue("=1+1"), "'=1+1");
  assert.equal(escapeCsvValue("+1"), "'+1");
  assert.equal(escapeCsvValue("-1"), "'-1");
  assert.equal(escapeCsvValue("@cmd"), "'@cmd");
  assert.equal(escapeCsvValue("=SUM(A1,B1)"), "\"'=SUM(A1,B1)\"");
  assert.equal(escapeCsvValue(" =1+1"), "' =1+1");
});

test("joins values into one CSV row", () => {
  assert.equal(toCsvRow(["a", "b,c"]), 'a,"b,c"');
});

test("builds a UTC-dated export path", () => {
  const result = defaultExportPath(
    "exports",
    new Date("2026-01-02T03:04:05Z"),
  );
  assert.ok(
    result.endsWith(join("exports", "leads-2026-01-02.csv")),
  );
});

test("exports leads with BOM, header, and escaped values", () => {
  const dir = mkdtempSync(join(tmpdir(), "landing-export-"));
  const db = openDb(":memory:");

  insertLead(db, {
    name: "Анна",
    email: "anna@example.com",
    message: "a,b",
  });
  insertLead(db, {
    name: "=SUM(A1,B1)",
    email: "x@y.co",
    message: 'quote " and\nnewline',
  });

  const output = join(dir, "leads.csv");
  try {
    const result = exportLeadsCsv(db, output);
    assert.equal(result.count, 2);
    assert.equal(result.path, output);

    const content = readFileSync(output, "utf8");
    assert.ok(content.startsWith("﻿"));
    assert.match(content, /id,name,email,message,createdAt/);
    assert.match(content, /"a,b"/);
    assert.match(content, /'=SUM\(A1,B1\)/);
    assert.match(content, /quote "" and/);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app.ts";
import { loadConfig, type AppConfig } from "../src/config.ts";
import { openDb } from "../src/db/index.ts";
import { startServer } from "../src/server.ts";

function listen(app: ReturnType<typeof createApp>): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0);
    server.once("listening", () => resolve(server));
    server.once("error", reject);
  });
}

function closeServer(server: Server): Promise<void> {
  server.closeAllConnections();
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

function createStaticFixture(): string {
  const dir = mkdtempSync(join(tmpdir(), "landing-static-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(
    join(dir, "index.html"),
    '<!doctype html><html><body><div id="root">fixture</div></body></html>',
  );
  writeFileSync(join(dir, "assets", "app.js"), "console.log('ok');\n");
  return dir;
}

test("loadConfig reads env values and resolves project paths", () => {
  const config = loadConfig({
    PORT: "3100",
    DATABASE_PATH: "data/custom.db",
    RATE_LIMIT_MAX: "7",
    RATE_LIMIT_WINDOW_MS: "1000",
  });

  assert.equal(config.port, 3100);
  assert.ok(config.databasePath.endsWith(join("data", "custom.db")));
  assert.equal(config.rateLimitMax, 7);
  assert.equal(config.rateLimitWindowMs, 1000);
  assert.ok(config.frontendDistPath.endsWith(join("frontend", "dist")));
});

test("loadConfig rejects an invalid port", () => {
  assert.throws(() => loadConfig({ PORT: "70000" }));
});

test("serves static files, keeps API 404s, and blocks file-like fallbacks", async (t) => {
  const staticDir = createStaticFixture();
  const db = openDb(":memory:");
  const app = createApp(db, { staticDir });
  const server = await listen(app);
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  t.after(async () => {
    await closeServer(server);
    db.close();
    rmSync(staticDir, { recursive: true, force: true });
  });

  const root = await fetch(`${baseUrl}/`);
  assert.equal(root.status, 200);
  assert.match(await root.text(), /fixture/);

  assert.equal((await fetch(`${baseUrl}/assets/app.js`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/data/leads.db`)).status, 404);
  assert.equal((await fetch(`${baseUrl}/leads.db`)).status, 404);

  const unknownApi = await fetch(`${baseUrl}/api/unknown`);
  assert.equal(unknownApi.status, 404);
  assert.deepEqual(await unknownApi.json(), {
    ok: false,
    error: "not_found",
  });
});

test("startServer listens, serves health, and closes the database", async () => {
  const staticDir = createStaticFixture();
  const config: AppConfig = {
    port: 0,
    databasePath: ":memory:",
    frontendDistPath: staticDir,
    exportDir: join(staticDir, "exports"),
    rateLimitMax: 5,
    rateLimitWindowMs: 600_000,
  };

  const running = await startServer(config);
  const address = running.server.address() as AddressInfo;

  try {
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/health`,
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ok" });
  } finally {
    await running.close();
    assert.equal(running.db.open, false);
    rmSync(staticDir, { recursive: true, force: true });
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type Database from "better-sqlite3";
import type { AppConfig } from "../backend/src/config.ts";
import {
  startServer,
  type RunningServer,
} from "../backend/src/server.ts";

const distDir = resolve("frontend/dist");

function createConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    port: 0,
    databasePath: ":memory:",
    frontendDistPath: distDir,
    exportDir: resolve("out"),
    rateLimitMax: 100,
    rateLimitWindowMs: 60_000,
    ...overrides,
  };
}

function leadCount(db: Database.Database): number {
  const row = db.prepare("SELECT COUNT(*) AS count FROM leads").get() as {
    count: number;
  };
  return row.count;
}

function postLead(
  baseUrl: string,
  body: Record<string, unknown>,
): Promise<Response> {
  return fetch(`${baseUrl}/api/leads`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("served build and API work end to end", async (t) => {
  assert.ok(
    existsSync(join(distDir, "index.html")),
    "run npm run build before npm run smoke",
  );

  const running = await startServer(createConfig());
  t.after(async () => {
    await running.close();
  });

  const address = running.server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const root = await fetch(`${baseUrl}/`);
  assert.equal(root.status, 200);
  const html = await root.text();
  assert.match(html, /id="root"/);
  assert.match(html, /@tailwindcss\/browser/);

  const assetPath = html.match(/src="([^"]+\.js)"/)?.[1];
  assert.ok(assetPath, "hashed JS asset is referenced");
  assert.equal((await fetch(`${baseUrl}${assetPath}`)).status, 200);

  const cssPath = html.match(/href="([^"]+\.css)"/)?.[1];
  assert.ok(cssPath, "hashed CSS asset is referenced");
  const cssResponse = await fetch(`${baseUrl}${cssPath}`);
  assert.equal(cssResponse.status, 200);
  assert.match(
    cssResponse.headers.get("content-type") ?? "",
    /text\/css/,
  );
  const css = await cssResponse.text();
  assert.match(css, /--color-bg:#0a0a0a/);
  assert.match(css, /url\(\/stage-bg\.webp\)/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.doesNotMatch(css, /background-attachment/);
  assert.doesNotMatch(css, /@apply|@theme/);

  const stageImage = await fetch(`${baseUrl}/stage-bg.webp`);
  assert.equal(stageImage.status, 200);
  assert.match(
    stageImage.headers.get("content-type") ?? "",
    /image\/webp/,
  );
  const imageBytes = new Uint8Array(await stageImage.arrayBuffer());
  assert.ok(imageBytes.byteLength > 1000, "stage image is non-empty");
  assert.equal(String.fromCharCode(...imageBytes.slice(0, 4)), "RIFF");
  assert.equal(String.fromCharCode(...imageBytes.slice(8, 12)), "WEBP");

  const health = await fetch(`${baseUrl}/api/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: "ok" });

  const valid = await postLead(baseUrl, {
    name: "Анна",
    email: "anna@example.com",
    message: "Smoke",
  });
  assert.equal(valid.status, 201);
  assert.equal(leadCount(running.db), 1);

  const invalid = await postLead(baseUrl, {
    name: "",
    email: "not-an-email",
  });
  assert.equal(invalid.status, 400);
  assert.equal(leadCount(running.db), 1);

  const honeypot = await postLead(baseUrl, {
    name: "Бот",
    email: "bot@example.com",
    message: "",
    hpField: "spam",
  });
  assert.equal(honeypot.status, 201);
  assert.equal(leadCount(running.db), 1);

  const unknownApi = await fetch(`${baseUrl}/api/unknown`);
  assert.equal(unknownApi.status, 404);
  assert.deepEqual(await unknownApi.json(), {
    ok: false,
    error: "not_found",
  });

  assert.equal((await fetch(`${baseUrl}/data/leads.db`)).status, 404);
});

test("restart preserves stored leads", async () => {
  const dir = mkdtempSync(join(tmpdir(), "landing-smoke-"));
  const databasePath = join(dir, "leads.db");
  let first: RunningServer | undefined;
  let second: RunningServer | undefined;

  try {
    first = await startServer(createConfig({ databasePath }));
    const firstPort = (first.server.address() as AddressInfo).port;
    const created = await postLead(`http://127.0.0.1:${firstPort}`, {
      name: "Иван",
      email: "ivan@example.com",
      message: "",
    });
    assert.equal(created.status, 201);
    assert.equal(leadCount(first.db), 1);
    await first.close();
    first = undefined;

    second = await startServer(createConfig({ databasePath }));
    assert.equal(leadCount(second.db), 1);
    await second.close();
    second = undefined;
  } finally {
    if (first !== undefined) {
      await first.close().catch(() => undefined);
    }
    if (second !== undefined) {
      await second.close().catch(() => undefined);
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

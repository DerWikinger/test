import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import express from "express";
import { createApp, type AppOptions } from "../src/app.ts";
import { countLeads, openDb } from "../src/db/index.ts";
import { createRateLimiter } from "../src/middleware/rateLimit.ts";

interface TestServer {
  baseUrl: string;
  db: ReturnType<typeof openDb>;
  close: () => Promise<void>;
}

async function startServer(options: AppOptions = {}): Promise<TestServer> {
  const db = openDb(":memory:");
  const app = createApp(db, options);
  const server = app.listen(0);
  await new Promise<void>((resolve) => {
    server.once("listening", () => resolve());
  });
  const address = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    db,
    async close() {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      try {
        db.close();
      } catch {
        // The 500-path test closes the database before teardown.
      }
    },
  };
}

function validBody(): Record<string, string> {
  return {
    name: "Анна",
    email: "anna@example.com",
    message: "Здравствуйте",
  };
}

function postJson(
  baseUrl: string,
  body: string,
  contentType = "application/json",
): Promise<Response> {
  return fetch(`${baseUrl}/api/leads`, {
    method: "POST",
    headers: { "content-type": contentType },
    body,
  });
}

test("rejects a non-JSON content type with 415", async (t) => {
  const context = await startServer();
  t.after(() => context.close());

  const response = await postJson(
    context.baseUrl,
    JSON.stringify(validBody()),
    "text/plain",
  );
  assert.equal(response.status, 415);
  assert.deepEqual(await response.json(), {
    ok: false,
    error: "unsupported_media_type",
  });
});

test("rejects an oversized body with 413", async (t) => {
  const context = await startServer();
  t.after(() => context.close());

  const body = JSON.stringify({
    ...validBody(),
    message: "x".repeat(20_000),
  });
  const response = await postJson(context.baseUrl, body);
  assert.equal(response.status, 413);
  assert.equal(
    ((await response.json()) as { error: string }).error,
    "payload_too_large",
  );
});

test("rejects malformed JSON with 400", async (t) => {
  const context = await startServer();
  t.after(() => context.close());

  const response = await postJson(context.baseUrl, "{");
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    ok: false,
    error: "invalid_json",
  });
  assert.equal(countLeads(context.db), 0);
});

test("rate limit returns 429 with Retry-After and stores only accepted leads", async (t) => {
  const context = await startServer({
    rateLimit: { max: 2, windowMs: 60_000 },
  });
  t.after(() => context.close());

  for (let index = 0; index < 2; index += 1) {
    const response = await postJson(
      context.baseUrl,
      JSON.stringify({ ...validBody(), requestId: `accepted-${index}` }),
    );
    assert.equal(response.status, 201);
  }

  const limited = await postJson(
    context.baseUrl,
    JSON.stringify({ ...validBody(), requestId: "limited" }),
  );
  assert.equal(limited.status, 429);
  assert.deepEqual(await limited.json(), {
    ok: false,
    error: "rate_limited",
  });
  assert.ok(Number(limited.headers.get("retry-after")) >= 1);
  assert.equal(countLeads(context.db), 2);
});

test("sets baseline security headers and hides X-Powered-By", async (t) => {
  const context = await startServer();
  t.after(() => context.close());

  const response = await fetch(`${context.baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(
    response.headers.get("permissions-policy"),
    "camera=(), microphone=(), geolocation=()",
  );
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("x-powered-by"), null);
});

test("forced database failure returns a generic 500 without internals", async (t) => {
  const context = await startServer();
  t.after(() => context.close());
  context.db.close();

  const response = await postJson(
    context.baseUrl,
    JSON.stringify(validBody()),
  );
  const text = await response.text();

  assert.equal(response.status, 500);
  assert.deepEqual(JSON.parse(text), {
    ok: false,
    error: "internal_error",
  });
  assert.ok(!text.toLowerCase().includes("select"));
  assert.ok(!text.toLowerCase().includes("better-sqlite3"));
  assert.ok(!text.includes("backend"));
});

test("does not log lead PII", async (t) => {
  const context = await startServer();
  t.after(() => context.close());

  const captured: string[] = [];
  const originalLog = console.log;
  const originalError = console.error;
  const originalWarn = console.warn;
  const capture = (...args: unknown[]) => {
    captured.push(args.map(String).join(" "));
  };
  console.log = capture;
  console.error = capture;
  console.warn = capture;

  try {
    const response = await postJson(
      context.baseUrl,
      JSON.stringify(validBody()),
    );
    assert.equal(response.status, 201);
  } finally {
    console.log = originalLog;
    console.error = originalError;
    console.warn = originalWarn;
  }

  const joined = captured.join(" ");
  assert.ok(!joined.includes("anna@example.com"));
  assert.ok(!joined.includes("Анна"));
  assert.ok(!joined.includes("Здравствуйте"));
});

test("rate limiter map stays bounded", async () => {
  let now = 0;
  const limiter = createRateLimiter({
    max: 1,
    windowMs: 1_000,
    maxEntries: 2,
    now: () => now,
    key: (request) => String(request.headers["x-test-key"] ?? "unknown"),
  });

  const app = express();
  app.get("/limited", limiter.middleware, (_request, response) => {
    response.json({ ok: true });
  });
  const server = app.listen(0);
  await new Promise<void>((resolve) => {
    server.once("listening", () => resolve());
  });
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  for (let index = 0; index < 5; index += 1) {
    await fetch(`${baseUrl}/limited`, {
      headers: { "x-test-key": `key-${index}` },
    });
  }

  assert.ok(limiter.size() <= 2);

  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

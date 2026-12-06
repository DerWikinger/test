import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApp, type AppOptions } from "../src/app.ts";
import { countLeads, openDb } from "../src/db/index.ts";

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
      db.close();
    },
  };
}

function postLead(
  baseUrl: string,
  body: unknown,
): Promise<Response> {
  return fetch(`${baseUrl}/api/leads`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("health returns ok", async (t) => {
  const context = await startServer();
  t.after(() => context.close());

  const response = await fetch(`${context.baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("valid lead returns 201 and inserts one row", async (t) => {
  const context = await startServer();
  t.after(() => context.close());

  const response = await postLead(context.baseUrl, {
    name: "Анна",
    email: "anna@example.com",
    message: "Здравствуйте",
  });

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(countLeads(context.db), 1);
});

test("stores SQL-shaped text literally and keeps the table intact", async (t) => {
  const context = await startServer();
  t.after(() => context.close());

  const payload = {
    name: "О'Брайен",
    email: "sql@example.com",
    message: "'; DROP TABLE leads; --",
  };

  const response = await postLead(context.baseUrl, payload);
  assert.equal(response.status, 201);
  assert.equal(countLeads(context.db), 1);

  const row = context.db
    .prepare("SELECT name, message FROM leads")
    .get() as { name: string; message: string };
  assert.equal(row.name, payload.name);
  assert.equal(row.message, payload.message);
});

test("invalid payloads return 400 and insert nothing", async (t) => {
  const context = await startServer();
  t.after(() => context.close());

  const invalidBodies: unknown[] = [
    { email: "anna@example.com" },
    { name: "Анна", email: "not-an-email" },
    { name: "Анна", email: "anna@example.com", message: "я".repeat(2001) },
    [],
  ];

  for (const body of invalidBodies) {
    const response = await postLead(context.baseUrl, body);
    assert.equal(response.status, 400);
    const payload = (await response.json()) as {
      ok: boolean;
      errors: { field: string }[];
    };
    assert.equal(payload.ok, false);
    assert.ok(Array.isArray(payload.errors));
  }

  assert.equal(countLeads(context.db), 0);
});

test("honeypot returns success-shaped response without inserting", async (t) => {
  const context = await startServer();
  t.after(() => context.close());

  const response = await postLead(context.baseUrl, {
    name: "Бот",
    email: "bot@example.com",
    message: "",
    hpField: "spam",
  });

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(countLeads(context.db), 0);
});

test("duplicate requestId does not create a duplicate row", async (t) => {
  const context = await startServer();
  t.after(() => context.close());

  const body = {
    name: "Анна",
    email: "anna@example.com",
    message: "",
    requestId: "request-1",
  };

  assert.equal((await postLead(context.baseUrl, body)).status, 201);
  assert.equal((await postLead(context.baseUrl, body)).status, 201);
  assert.equal(countLeads(context.db), 1);
});

test("unknown API route returns JSON 404", async (t) => {
  const context = await startServer();
  t.after(() => context.close());

  const response = await fetch(`${context.baseUrl}/api/unknown`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    ok: false,
    error: "not_found",
  });
});

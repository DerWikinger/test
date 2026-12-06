import type { Server } from "node:http";
import type Database from "better-sqlite3";
import { createApp, type AppOptions } from "./app.ts";
import type { AppConfig } from "./config.ts";
import { openDb } from "./db/index.ts";

export interface RunningServer {
  server: Server;
  db: Database.Database;
  close: () => Promise<void>;
}

export async function startServer(
  config: AppConfig,
  options: AppOptions = {},
): Promise<RunningServer> {
  const db = openDb(config.databasePath);
  const app = createApp(db, {
    ...options,
    staticDir: config.frontendDistPath,
    rateLimit:
      options.rateLimit ?? {
        max: config.rateLimitMax,
        windowMs: config.rateLimitWindowMs,
      },
  });

  const server = app.listen(config.port);
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;

  try {
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error) => reject(error);
      server.once("error", onError);
      server.once("listening", () => {
        server.off("error", onError);
        resolve();
      });
    });
  } catch (error) {
    try {
      db.close();
    } catch {
      // The database may already be unusable after a failed bind.
    }
    throw error;
  }

  return {
    server,
    db,
    async close() {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      try {
        db.close();
      } catch {
        // The database may already be closed by a test.
      }
    },
  };
}

import path from "node:path";

export const projectName = "landing-mvp";
export const defaultPort = 3000;

export const projectRoot = path.resolve(import.meta.dirname, "../..");

export interface AppConfig {
  port: number;
  databasePath: string;
  frontendDistPath: string;
  exportDir: string;
  rateLimitMax: number;
  rateLimitWindowMs: number;
}

function readInteger(
  value: string | undefined,
  fallback: number,
  name: string,
  min: number,
  max: number,
): number {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`Некорректное значение ${name}`);
  }
  return parsed;
}

function resolveFromRoot(value: string): string {
  if (value === ":memory:") {
    return value;
  }
  return path.isAbsolute(value) ? value : path.resolve(projectRoot, value);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: readInteger(env.PORT, defaultPort, "PORT", 1, 65_535),
    databasePath: resolveFromRoot(env.DATABASE_PATH ?? "data/leads.db"),
    frontendDistPath: path.resolve(projectRoot, "frontend/dist"),
    exportDir: path.resolve(projectRoot, "exports"),
    rateLimitMax: readInteger(
      env.RATE_LIMIT_MAX,
      5,
      "RATE_LIMIT_MAX",
      1,
      1_000_000,
    ),
    rateLimitWindowMs: readInteger(
      env.RATE_LIMIT_WINDOW_MS,
      600_000,
      "RATE_LIMIT_WINDOW_MS",
      1,
      86_400_000,
    ),
  };
}

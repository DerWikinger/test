import { loadConfig } from "./config.ts";
import { startServer } from "./server.ts";

function isErrno(error: unknown, code: string): boolean {
  return error instanceof Error && (error as NodeJS.ErrnoException).code === code;
}

async function main(): Promise<void> {
  const config = loadConfig();

  let running;
  try {
    running = await startServer(config);
  } catch (error) {
    if (isErrno(error, "EADDRINUSE")) {
      console.error(`Порт ${config.port} уже занят`);
      process.exit(1);
    }
    throw error;
  }

  console.log(`Landing MVP: http://127.0.0.1:${config.port}`);

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(`${signal}: завершение работы`);
    await running.close();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}

main().catch(() => {
  console.error("Не удалось запустить сервер");
  process.exit(1);
});

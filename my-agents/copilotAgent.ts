const randomUUID = (globalThis as typeof globalThis & {
  crypto: { randomUUID: () => string };
}).crypto.randomUUID.bind(globalThis.crypto);
const process = (globalThis as typeof globalThis & {
  process: {
    env: Record<string, string | undefined>;
    once: (event: "SIGINT" | "SIGTERM", listener: () => void) => unknown;
  };
}).process;
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  CopilotClient,
  type CopilotSession,
  type PermissionRequest,
  type PermissionRequestResult,
  type UserInputRequest,
  type UserInputResponse,
} from "@microsoft/copilot-sdk";
import { Bot, GrammyError, InlineKeyboard, type Context } from "grammy";

const execFileAsync = promisify(execFile);
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_COPILOT_TOKEN;
const TELEGRAM_USER_ID = process.env.TELEGRAM_USER_ID;
const PROJECT_DIR = process.env.COPILOT_WORKSPACE ?? "C:\\projects\\test";
const REQUEST_TIMEOUT_MS = 30 * 60 * 1000;
const INTERACTION_TIMEOUT_MS = 5 * 60 * 1000;
const TELEGRAM_MESSAGE_LIMIT = 4000;

if (!TELEGRAM_BOT_TOKEN) {
  throw new Error("Укажите токен бота в переменной окружения TELEGRAM_BOT_COPILOT_TOKEN.");
}
if (!TELEGRAM_USER_ID || !/^\d+$/.test(TELEGRAM_USER_ID)) {
  throw new Error("Укажите числовой Telegram ID в переменной окружения TELEGRAM_USER_ID.");
}

const bot = new Bot(TELEGRAM_BOT_TOKEN);
const copilot = new CopilotClient({ mode: "coding-agent" });

interface ActiveJob {
  prompt: string;
  status: string;
  startedAt: number;
  stopRequested: boolean;
}

interface ChatState {
  session?: CopilotSession;
  sessionCreation?: Promise<CopilotSession>;
  resettingSession?: boolean;
  job?: ActiveJob;
}

interface PendingPermission {
  chatId: number;
  finish: (result: PermissionRequestResult) => void;
}

interface PendingQuestion {
  chatId: number;
  choices: string[];
  allowFreeform: boolean;
  finish: (response: UserInputResponse) => void;
}

const chats = new Map<number, ChatState>();
const pendingPermissions = new Map<string, PendingPermission>();
const pendingQuestions = new Map<string, PendingQuestion>();
const questionByChat = new Map<number, string>();

function getChatState(chatId: number): ChatState {
  let state = chats.get(chatId);
  if (!state) {
    state = {};
    chats.set(chatId, state);
  }
  return state;
}

function truncate(text: string, limit = TELEGRAM_MESSAGE_LIMIT): string {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

async function answerCallbackQuery(ctx: Context, text: string): Promise<void> {
  try {
    await ctx.answerCallbackQuery({ text });
  } catch (error) {
    if (
      error instanceof GrammyError &&
      error.error_code === 400 &&
      /query is too old|query id is invalid/i.test(error.description)
    ) {
      console.warn("Telegram callback query expired before it could be answered.");
      return;
    }
    throw error;
  }
}

async function requireCopilotAuthentication(ctx: Context): Promise<boolean> {
  try {
    const auth = await copilot.getAuthStatus();
    if (auth.isAuthenticated) return true;

    await ctx.reply(
      `Copilot SDK не авторизован${auth.statusMessage ? `: ${auth.statusMessage}` : "."}\n\n` +
        "Установите GitHub Copilot CLI и выполните вход в GitHub от имени того же пользователя Windows, " +
        "который запускает бота. Затем перезапустите бота.\n\n" +
        "Либо задайте COPILOT_GITHUB_TOKEN в окружении процесса бота. Не отправляйте токен в Telegram.",
    );
    return false;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await ctx.reply(`Не удалось проверить авторизацию Copilot: ${message}`);
    return false;
  }
}

function describePermission(request: PermissionRequest): string {
  const details = [`Copilot запрашивает подтверждение действия (${request.kind}).`];

  if ("intention" in request && request.intention) {
    details.push(`Причина: ${request.intention}`);
  }
  if ("fullCommandText" in request) {
    details.push(`Команда:\n${request.fullCommandText}`);
  }
  if ("fileName" in request) {
    details.push(`Файл: ${request.fileName}`);
  }
  if ("diff" in request && request.diff) {
    details.push(`Изменения:\n${request.diff}`);
  }
  if ("warning" in request && request.warning) {
    details.push(`Предупреждение: ${request.warning}`);
  }
  if ("requestSandboxBypass" in request && request.requestSandboxBypass) {
    details.push("⚠️ Запрос требует запуска вне обычных ограничений песочницы.");
  }

  return truncate(details.join("\n\n"));
}

function requestPermission(
  chatId: number,
  request: PermissionRequest,
): Promise<PermissionRequestResult> {
  const requestId = randomUUID();
  console.info("Запрос подтверждения Copilot:", {
    chatId,
    requestId,
    kind: request.kind,
    description: describePermission(request),
  });

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (result: PermissionRequestResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      pendingPermissions.delete(requestId);
      console.info("Решение по запросу Copilot:", { chatId, requestId, result });
      resolve(result);
    };
    const timer = setTimeout(
      () => finish({ kind: "reject", feedback: "Время ожидания подтверждения истекло." }),
      INTERACTION_TIMEOUT_MS,
    );

    pendingPermissions.set(requestId, { chatId, finish });
    void bot.api
      .sendMessage(chatId, describePermission(request), {
        reply_markup: new InlineKeyboard()
          .text("Разрешить один раз", `permission:approve:${requestId}`)
          .text("Отклонить", `permission:reject:${requestId}`),
      })
      .catch((error: unknown) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        pendingPermissions.delete(requestId);
        reject(error);
      });
  });
}

function requestUserInput(chatId: number, request: UserInputRequest): Promise<UserInputResponse> {
  const requestId = randomUUID();
  const keyboard = new InlineKeyboard();
  for (const [index, choice] of (request.choices ?? []).slice(0, 8).entries()) {
    keyboard.text(truncate(choice, 60), `answer:${requestId}:${index}`).row();
  }

  console.info("Вопрос Copilot:", {
    chatId,
    question: request.question,
    choices: request.choices ?? [],
  });

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (response: UserInputResponse) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      pendingQuestions.delete(requestId);
      if (questionByChat.get(chatId) === requestId) questionByChat.delete(chatId);
      console.info("Ответ на вопрос Copilot:", { chatId, answer: response.answer });
      resolve(response);
    };
    const timer = setTimeout(
      () =>
        finish({
          answer: "Пользователь не ответил на уточнение вовремя.",
          wasFreeform: true,
        }),
      INTERACTION_TIMEOUT_MS,
    );

    pendingQuestions.set(requestId, {
      chatId,
      choices: request.choices ?? [],
      allowFreeform: request.allowFreeform !== false || !request.choices?.length,
      finish,
    });
    questionByChat.set(chatId, requestId);
    const replyMarkup = request.choices?.length ? keyboard : undefined;

    void bot.api
      .sendMessage(chatId, truncate(`❓ Уточнение от Copilot:\n\n${request.question}`), {
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      })
      .catch((error: unknown) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        pendingQuestions.delete(requestId);
        if (questionByChat.get(chatId) === requestId) questionByChat.delete(chatId);
        reject(error);
      });
  });
}

function settlePendingInteractions(chatId: number): void {
  for (const [requestId, pending] of pendingPermissions) {
    if (pending.chatId === chatId) {
      pending.finish({ kind: "reject", feedback: "Запрос остановлен пользователем." });
      pendingPermissions.delete(requestId);
    }
  }

  const questionId = questionByChat.get(chatId);
  if (questionId) {
    pendingQuestions.get(questionId)?.finish({
      answer: "Запрос остановлен пользователем.",
      wasFreeform: true,
    });
  }
}

async function createSession(chatId: number, state: ChatState): Promise<CopilotSession> {
  const toolExecutions = new Map<
    string,
    { toolName: string; arguments: unknown }
  >();
  const session = await copilot.createSession({
    model: "auto",
    workingDirectory: PROJECT_DIR,
    events: { streaming: true },
    permissions: {
      mode: "manual",
      onRequest: async (request) => {
        if (state.job?.prompt === "сделай коммит") {
          console.info("Автоматически разрешено действие Copilot для запроса коммита:", {
            chatId,
            kind: request.kind,
          });
          return { kind: "approve-once" };
        }

        if (state.job) state.job.status = "Ожидает подтверждения";
        try {
          return await requestPermission(chatId, request);
        } finally {
          if (state.job && !state.job.stopRequested) state.job.status = "Выполняется";
        }
      },
    },
    interaction: {
      onUserInputRequest: async (request) => {
        if (state.job) state.job.status = "Ожидает уточнения";
        try {
          return await requestUserInput(chatId, request);
        } finally {
          if (state.job && !state.job.stopRequested) state.job.status = "Выполняется";
        }
      },
    },
  });

  session.on("tool.execution_start", (event) => {
    toolExecutions.set(event.data.toolCallId, {
      toolName: event.data.toolName,
      arguments: event.data.arguments,
    });
    console.info("Вызов инструмента Copilot:", {
      chatId,
      toolCallId: event.data.toolCallId,
      toolName: event.data.toolName,
      arguments: event.data.arguments,
    });
    if (state.job && !state.job.stopRequested) {
      state.job.status = `Выполняется: ${event.data.toolTitle ?? event.data.toolName}`;
    }
  });
  session.on("tool.execution_complete", (event) => {
    const execution = toolExecutions.get(event.data.toolCallId);
    toolExecutions.delete(event.data.toolCallId);
    console.info("Результат выполнения инструмента Copilot:", {
      chatId,
      toolCallId: event.data.toolCallId,
      toolName: execution?.toolName,
      arguments: execution?.arguments,
      success: event.data.success,
      result: event.data.result?.detailedContent ?? event.data.result?.content,
      error: event.data.error,
    });
  });
  return session;
}

async function getSession(chatId: number, state: ChatState): Promise<CopilotSession> {
  if (state.session) return state.session;
  if (!state.sessionCreation) {
    state.sessionCreation = createSession(chatId, state);
  }

  const creation = state.sessionCreation;
  try {
    const session = await creation;
    state.session = session;
    return session;
  } finally {
    if (state.sessionCreation === creation) state.sessionCreation = undefined;
  }
}

bot.use(async (ctx, next) => {
  if (String(ctx.from?.id) !== TELEGRAM_USER_ID || ctx.chat?.type !== "private") {
    return;
  }
  await next();
});

async function executeTextRequest(ctx: Context, prompt: string): Promise<void> {
  const chatId = ctx.chat?.id;
  if (chatId === undefined) return;

  const state = getChatState(chatId);
  if (state.resettingSession) {
    await ctx.reply("Создаю новую сессию. Повторите запрос через несколько секунд.");
    return;
  }
  if (state.job) {
    await ctx.reply("Copilot ещё выполняет запрос. Используйте /status или /stop.");
    return;
  }
  if (!(await requireCopilotAuthentication(ctx))) return;

  const job: ActiveJob = {
    prompt,
    status: "Выполняется",
    startedAt: Date.now(),
    stopRequested: false,
  };
  state.job = job;
  console.info("Запрос пользователя Copilot:", { chatId, prompt: job.prompt });
  void executeCopilotJob(chatId, state, job);
}

bot.command("new", async (ctx) => {
  const chatId = ctx.chat.id;
  const state = getChatState(chatId);
  if (state.job || state.resettingSession) {
    await ctx.reply("Сначала остановите выполняющийся запрос командой /stop.");
    return;
  }

  state.resettingSession = true;
  try {
    if (!(await requireCopilotAuthentication(ctx))) return;
    const previousSession = state.session ?? (await state.sessionCreation);
    state.session = undefined;
    state.sessionCreation = undefined;
    await previousSession?.disconnect();
    state.session = await createSession(chatId, state);
    await ctx.reply(`🆕 Новая сессия готова.\nПроект: ${PROJECT_DIR}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await ctx.reply(`Не удалось создать сессию Copilot: ${message}`);
  } finally {
    state.resettingSession = false;
  }
});

bot.command("status", async (ctx) => {
  const state = getChatState(ctx.chat.id);
  let authSummary = "Авторизация Copilot: не удалось проверить.";
  try {
    const auth = await copilot.getAuthStatus();
    authSummary = auth.isAuthenticated
      ? `Авторизация Copilot: есть${auth.authType ? ` (${auth.authType})` : ""}.`
      : `Авторизация Copilot: отсутствует${auth.statusMessage ? ` (${auth.statusMessage})` : ""}.`;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    authSummary = `Авторизация Copilot: ошибка проверки (${message}).`;
  }

  if (state.resettingSession) {
    await ctx.reply(`Создаю новую сессию Copilot…\n${authSummary}`);
    return;
  }

  const job = state.job;
  const status = job
    ? `Статус: ${job.status}\nЗапрос: ${truncate(job.prompt, 500)}\nПрошло: ${Math.floor((Date.now() - job.startedAt) / 1000)} сек.`
    : "Статус: запросов в работе нет.";
  await ctx.reply(
    `${status}\n${authSummary}\nСессия: ${state.session?.sessionId ?? "не создана"}\nПроект: ${PROJECT_DIR}`,
  );
});

bot.command("git_status", async (ctx) => {
  const command = "git status";
  console.info("Выполнение команды:", { command, cwd: PROJECT_DIR });
  try {
    const { stdout, stderr } = await execFileAsync("git", ["status"], { cwd: PROJECT_DIR });
    console.info("Результат выполнения команды:", {
      command,
      stdout,
      stderr,
      exitCode: 0,
    });
    const output = stdout.trim() || "Рабочее дерево чистое.";
    for (let offset = 0; offset < output.length; offset += TELEGRAM_MESSAGE_LIMIT) {
      await ctx.reply(output.slice(offset, offset + TELEGRAM_MESSAGE_LIMIT));
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const commandError =
      typeof error === "object" && error !== null
        ? (error as { stdout?: unknown; stderr?: unknown; code?: unknown })
        : undefined;
    console.error("Ошибка выполнения команды:", {
      command,
      cwd: PROJECT_DIR,
      stdout: commandError?.stdout,
      stderr: commandError?.stderr,
      exitCode: commandError?.code,
      error: message,
    });
    await ctx.reply(`Не удалось выполнить git status: ${message}`);
  }
});

bot.command("commit", async (ctx) => {
  await executeTextRequest(ctx, "сделай коммит");
});

bot.command("stop", async (ctx) => {
  const chatId = ctx.chat.id;
  const state = getChatState(chatId);
  const job = state.job;
  if (!job || (!state.session && !state.sessionCreation)) {
    await ctx.reply("Сейчас нет выполняющегося запроса.");
    return;
  }

  job.stopRequested = true;
  job.status = "Останавливается";
  settlePendingInteractions(chatId);
  try {
    const session = state.session ?? (await state.sessionCreation);
    if (!session) {
      await ctx.reply("Не удалось найти сессию для остановки.");
      return;
    }
    await session.abort();
    await ctx.reply("🛑 Запрос остановлен.");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await ctx.reply(`Не удалось остановить запрос: ${message}`);
  }
});

bot.callbackQuery(/^permission:(approve|reject):([0-9a-f-]+)$/i, async (ctx) => {
  const match = /^permission:(approve|reject):([0-9a-f-]+)$/i.exec(ctx.callbackQuery.data);
  if (!match) return;
  const [, decision, requestId] = match;
  const pending = pendingPermissions.get(requestId);
  if (!pending || pending.chatId !== ctx.callbackQuery.message?.chat.id) {
    await answerCallbackQuery(ctx, "Запрос уже завершён или устарел.");
    return;
  }

  pending.finish(
    decision === "approve"
      ? { kind: "approve-once" }
      : { kind: "reject", feedback: "Отклонено пользователем через Telegram." },
  );
  await answerCallbackQuery(ctx, decision === "approve" ? "Разрешено один раз" : "Отклонено");
});

bot.callbackQuery(/^answer:([0-9a-f-]+):(\d+)$/i, async (ctx) => {
  const match = /^answer:([0-9a-f-]+):(\d+)$/i.exec(ctx.callbackQuery.data);
  if (!match) return;
  const [, requestId, choiceIndex] = match;
  const pending = pendingQuestions.get(requestId);
  if (!pending || pending.chatId !== ctx.callbackQuery.message?.chat.id) {
    await answerCallbackQuery(ctx, "Уточнение уже завершено или устарело.");
    return;
  }

  const choice = pending.choices[Number(choiceIndex)];
  if (choice === undefined) {
    await answerCallbackQuery(ctx, "Этот вариант больше недоступен.");
    return;
  }
  pending.finish({ answer: choice, wasFreeform: false });
  await answerCallbackQuery(ctx, "Ответ отправлен Copilot");
});

bot.on("message:text", async (ctx) => {
  const chatId = ctx.chat.id;
  const pendingQuestionId = questionByChat.get(chatId);

  if (pendingQuestionId) {
    const pending = pendingQuestions.get(pendingQuestionId);
    if (pending && !pending.allowFreeform) {
      await ctx.reply("Пожалуйста, выберите один из вариантов в сообщении Copilot.");
      return;
    }
    pending?.finish({
      answer: ctx.message.text,
      wasFreeform: true,
    });
    await ctx.reply("Ответ отправлен Copilot.");
    return;
  }

  await executeTextRequest(ctx, ctx.message.text);
});

async function executeCopilotJob(
  chatId: number,
  state: ChatState,
  job: ActiveJob,
): Promise<void> {
  try {
    const session = await getSession(chatId, state);
    const response = await session.sendAndWait({ prompt: job.prompt }, REQUEST_TIMEOUT_MS);
    if (!job.stopRequested) {
      const output = response?.data.content || "Запрос завершён без текстового ответа.";
      for (let offset = 0; offset < output.length; offset += TELEGRAM_MESSAGE_LIMIT) {
        await bot.api.sendMessage(chatId, output.slice(offset, offset + TELEGRAM_MESSAGE_LIMIT));
      }
    }
  } catch (error) {
    if (!job.stopRequested) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("Ошибка выполнения запроса Copilot:", { chatId, error });
      try {
        await bot.api.sendMessage(chatId, `Ошибка Copilot: ${message}`);
      } catch (notificationError) {
        console.error("Не удалось отправить сообщение об ошибке Copilot:", {
          chatId,
          error: notificationError,
        });
      }
    }
  } finally {
    if (state.job === job) state.job = undefined;
  }
}

await copilot.start();
await bot.api.setMyCommands([
  { command: "new", description: "Новая сессия" },
  { command: "status", description: "Статус выполнения запроса" },
  { command: "git_status", description: "git status" },
  { command: "commit", description: "Сделай коммит" },
  { command: "stop", description: "Остановить запрос" },
]);

bot.catch((error) => {
  console.error("Ошибка обработки обновления Telegram:", error.error);
});

console.log(`Telegram-агент запущен. Проект: ${PROJECT_DIR}`);
void bot.start({ allowed_updates: ["message", "callback_query"] }).catch((error: unknown) => {
  console.error("Ошибка запуска Telegram-бота:", error);
  void shutdown().catch((shutdownError: unknown) =>
    console.error("Ошибка остановки агента после сбоя Telegram:", shutdownError),
  );
});

async function shutdown(): Promise<void> {
  bot.stop();
  for (const [chatId, state] of chats) {
    settlePendingInteractions(chatId);
    if (state.job && state.session) {
      try {
        await state.session.abort();
      } catch (error) {
        console.error("Не удалось остановить запрос Copilot при завершении:", error);
      }
    }
    if (state.session) {
      try {
        await state.session.disconnect();
      } catch (error) {
        console.error("Не удалось отключить сессию Copilot:", error);
      }
    }
  }
  await copilot.stop();
}

process.once("SIGINT", () => {
  void shutdown().catch((error: unknown) => console.error("Ошибка остановки агента:", error));
});
process.once("SIGTERM", () => {
  void shutdown().catch((error: unknown) => console.error("Ошибка остановки агента:", error));
});
// Команада для запуска в PowerShell
// npx --prefix my-agents tsx my-agents/copilotAgent.ts
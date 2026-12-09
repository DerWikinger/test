import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Bot, type Context } from "grammy";
import { query } from "@anthropic-ai/claude-agent-sdk";

const execFileAsync = promisify(execFile);
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_CLAUDE_TOKEN;
if (!TELEGRAM_BOT_TOKEN) {
  throw new Error("Укажите токен бота в переменной окружения TELEGRAM_BOT_CLAUDE_TOKEN.");
}

const bot = new Bot(TELEGRAM_BOT_TOKEN);
const TELEGRAM_USER_ID = process.env.TELEGRAM_USER_ID;
const PROJECT_DIR = "C:\\projects\\test";
const SYSTEM_PROMPT = {
  type: "preset" as const,
  preset: "claude_code" as const,
  append:
    "КРИТИЧЕСКОЕ ПРАВИЛО: Всегда отвечай пользователю строго на русском языке. " +
    "Если в коде, комментариях, документации или выводах терминала встречается текст на китайском языке — автоматически переводи его на русский. Никогда не используй китайские иероглифы в ответах.",
};
const ALLOWED_TOOLS = ["Read", "Glob", "Grep", "Edit", "Write", "Bash"];

let currentSessionId: string | undefined;
let isBusy = false;

bot.use(async (ctx, next) => {
  if (String(ctx.from?.id) !== TELEGRAM_USER_ID) {
    await ctx.reply("❌ У вас нет доступа к этому боту.");
    return;
  }
  await next();
});

bot.use(async (ctx, next) => {
  const time = new Date().toLocaleTimeString("ru-RU");
  const user = ctx.from?.username ? `@${ctx.from.username}` : `ID:${ctx.from?.id}`;

  if (ctx.message?.text) {
    console.log(`[${time}] 📩 Сообщение от ${user}: "${ctx.message.text}"`);
  } else if (ctx.callbackQuery?.data) {
    console.log(`[${time}] 🔘 Нажата inline-кнопка от ${user}: "${ctx.callbackQuery.data}"`);
  } else {
    console.log(`[${time}] 📦 Другое событие от ${user}`);
  }

  await next();
});

bot.command("new", async (ctx) => {
  if (isBusy) {
    await ctx.reply("⏳ Нельзя сбросить контекст, пока агент выполняет задачу.");
    return;
  }

  currentSessionId = undefined;
  await ctx.reply("🧹 Контекст очищен. Следующее сообщение начнет новую сессию.");
});

bot.command("status", async (ctx) => {
  await ctx.reply(
    `📂 Проект: \`${PROJECT_DIR}\`\n` +
      `🔗 Сессия: ${currentSessionId ? `\`${currentSessionId}\`` : "не начата"}\n` +
      `⚙️ Статус: ${isBusy ? "выполняет задачу..." : "свободен"}`,
    { parse_mode: "Markdown" },
  );
});

bot.command("plan", async (ctx) => {
  const task = ctx.match;
  if (!task) {
    await ctx.reply("Укажите задачу после команды, например: /plan добавь логирование");
    return;
  }

  await handleAgentPrompt(
    ctx,
    `Составь пошаговый план реализации без изменения файлов: ${task}`,
    "⏳ Передаю задачу на планирование...",
  );
});

bot.command("cc", async (ctx) => {
  const command = ctx.match;
  if (!command) {
    await ctx.reply("Введите команду Claude Code, например: /cc /review");
    return;
  }

  await handleAgentPrompt(ctx, command, `⚙️ Выполняю команду ${command}...`);
});

bot.command("diff", async (ctx) => {
  try {
    const { stdout } = await execFileAsync("git", ["status", "--short"], { cwd: PROJECT_DIR });
    await ctx.reply(stdout.trim() || "Нет незакоммиченных изменений.");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await ctx.reply(`Не удалось получить git status: ${message}`);
  }
});

bot.on("message:text", async (ctx) => {
  await handleAgentPrompt(ctx, ctx.message.text, "🤔 Думаю...");
});

await bot.api.setMyCommands([
  { command: "new", description: "🧹 Сбросить контекст (новая задача)" },
  { command: "status", description: "📊 Статус агента и сессии" },
  { command: "diff", description: "📝 Показать изменения (git status)" },
  { command: "plan", description: "🗒 Составить план задачи" },
  { command: "cc", description: "⚙️ Выполнить команду Claude Code" },
]);

console.log("🚀 Telegram-бот запущен. Напишите ему в Telegram!");
bot.start();

async function handleAgentPrompt(
  ctx: Context,
  prompt: string,
  initialStatus: string,
): Promise<void> {
  if (isBusy) {
    await ctx.reply("⏳ Агент еще выполняет предыдущую задачу. Дождитесь завершения.");
    return;
  }

  isBusy = true;
  let updateStatus: ((text: string) => Promise<void>) | undefined;

  try {
    const statusMessage = await ctx.reply(initialStatus);
    const chatId = ctx.chat?.id;
    if (chatId === undefined) {
      throw new Error("Не удалось определить чат для обновления статуса.");
    }

    let lastStatusText = initialStatus;
    updateStatus = async (text) => {
      if (text === lastStatusText) return;
      lastStatusText = text;
      try {
        await ctx.api.editMessageText(chatId, statusMessage.message_id, text);
      } catch (error) {
        console.warn("Не удалось обновить статус в Telegram:", error);
      }
    };

    const result = await runClaudeAgent(prompt, async (toolName, target) => {
      const logLine = `🛠 Инструмент: ${toolName} -> ${target.slice(0, 80)}`;
      console.log(`   ${logLine}`);
      await updateStatus?.(`🛠 Выполняю: ${toolName} ${target.slice(0, 60)}`);
    });

    await updateStatus("✅ Готово!");
    const output = result || "Задача выполнена (без текстового отчета).";
    for (let i = 0; i < output.length; i += 4000) {
      await ctx.reply(output.slice(i, i + 4000));
    }
  } catch (error) {
    await updateStatus?.("❌ Произошла ошибка");
    const message = error instanceof Error ? error.message : String(error);
    await ctx.reply(`Ошибка: ${message}`);
  } finally {
    isBusy = false;
  }
}

async function runClaudeAgent(
  prompt: string,
  onToolUse: (name: string, target: string) => Promise<void>,
): Promise<string> {
  let finalResult = "";

  for await (const message of query({
    prompt,
    options: {
      model: "deepseek-chat",
      cwd: PROJECT_DIR,
      systemPrompt: SYSTEM_PROMPT,
      ...(currentSessionId ? { resume: currentSessionId } : {}),
      allowedTools: ALLOWED_TOOLS,
    },
  })) {
    if (message.type === "system" && message.subtype === "init" && "session_id" in message) {
      currentSessionId = message.session_id as string;
    }

    if (message.type === "assistant" && Array.isArray(message.message?.content)) {
      for (const block of message.message.content) {
        if (block.type === "tool_use") {
          const input = block.input as Record<string, unknown>;
          const target = String(
            input.file_path || input.command || input.pattern || "",
          );
          await onToolUse(block.name, target);
        }
      }
    }

    if ("result" in message) {
      finalResult = message.result;
    }
  }

  return finalResult || "Задача выполнена (без текстового отчета).";
}
// Команада для запуска в PowerShell
// npx --prefix my-agents tsx my-agents/claudeCodeAgent.ts
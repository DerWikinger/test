---
_harness_template: "Plans.md.template"
_harness_version: "4.3.3"
---

# Plans.md - Task Tracking

> **Project**: test
> **Last updated**: 2026-12-05
> **Updated by**: Claude Code
> **Product contract**: `spec.md`
> **Plan Brief**: `.claude/state/views/plan-brief-2026-12-05.html`

---

## Summary

Landing MVP: одностраничный русскоязычный лендинг с формой заявки, Express API
только на запись и локальная SQLite. 15 задач в 4 фазах. Стек и границы
зафиксированы в `spec.md`; зависимости — в allowlist плана. Реализация не
начата: все задачи в `cc:TODO`.

Spec delta: создан root `spec.md` (Purpose, Users, Core Rules, API/Data,
Non-Goals, Open Decisions).

Quality gates: `team_validation_mode: subagent` (Product, Architecture,
Security, QA/Skeptic). `formatter_baseline: missing`; вместо ESLint/Prettier
используются `tsc --noEmit`, `node:test`, `git diff --check` из-за запрета
новых зависимостей. CI отсутствует: `CI: NOT RUN — no git remote`.

---

## Phase 0: Foundations

Purpose: зафиксировать runtime, качество и совместимость нативного модуля до кода.

| Task | 内容 | DoD | Depends | Status |
|------|------|-----|---------|--------|
| 0.1 | `[Setup]` `[lane:gate]` `[tdd:skip:scaffold-config]` Корневой `package.json` (type module, engines >=26), `tsconfig.base.json`, backend/frontend tsconfig, `.gitignore`, `.env.example`, README-каркас, npm scripts (`dev:api`, `dev:web`, `typecheck`, `test`, `build`, `start`, `smoke`, `export:leads`). Зависимости строго по allowlist | `npm install` exit 0; `npm run typecheck` exit 0; `npm test` находит и запускает тривиальный `.ts`-тест с `# fail 0`; `git status --porcelain` не показывает `node_modules/`, `data/`, `out/`, `dist/`, `.env` | - | cc:完了 [38bca64] |
| 0.2-spike | `[spike]` `[lane:gate]` `[tdd:skip:spike]` Проверить better-sqlite3 на Node 26/ABI 147: открыть `:memory:`, создать таблицу, вставить и прочитать строку; зафиксировать версию и ABI | Команда spike печатает `1` и exit 0; evidence `out/evidence/sqlite-load.txt` с версией и ABI; у 13.x нет install script/prebuild-install, prebuild идёт в tarball — при провале остановка и эскалация PM, без автоматического node-gyp и без замены на `node:sqlite` | 0.1 | cc:TODO |
| 0.2 | `[DB]` `[lane:gate]` `[tdd:required]` Модуль БД: `openDb`, идемпотентная инициализация схемы (`user_version` + `CREATE TABLE IF NOT EXISTS`), WAL/busy_timeout, prepared insert/count/export query, путь из конфига | Тесты: двойная инициализация не падает; insert/select/count работают; SQL только prepared с bound-параметрами; `npm test` PASS | 0.2-spike | cc:TODO |

---

## Phase 1: Backend

Purpose: публичный write-only API с серверной валидацией, защитой и локальным экспортом.

| Task | 内容 | DoD | Depends | Status |
|------|------|-----|---------|--------|
| 1.1 | `[Validation]` `[lane:gate]` `[tdd:required]` Валидатор заявки: trim/lowercase, обязательные `name`/`email`, лимиты (name 100, email 254, message 2000), формат email, отказ не-объектов/массивов/не-строк, фиксированные коды ошибок и русские сообщения | Тесты покрывают: валидную заявку, пустой/отсутствующий `name`, пустой/отсутствующий `email`, невалидные email, превышение лимитов, не-строки, массив, вложенный объект; каждый кейс возвращает ожидаемый код | 0.2 | cc:TODO |
| 1.2 | `[API]` `[lane:gate]` `[tdd:required]` `createApp(db)`, `POST /api/leads`, `GET /api/health`, JSON 404 для неизвестных `/api/*`; honeypot → fake 201 без вставки; in-memory dedupe по `requestId` (TTL 10 мин) | Route-тесты на `:memory:` DB через `app.listen(0)` + `fetch`: 201 valid; 400 invalid matrix; honeypot 201 и 0 строк; повтор `requestId` → 1 строка; health 200 `{status:"ok"}`; `/api/unknown` JSON 404; teardown закрывает server и DB | 1.1 | cc:TODO |
| 1.3 | `[Security]` `[lane:gate]` `[tdd:required]` Middleware: только `application/json` (415), тело ≤16 kb (413), in-memory rate limit (default 5/10 мин, `Retry-After`, bounded map), базовые headers, без `X-Powered-By`, generic 500, логи без PII | Тесты: 415, 413, 429 + `Retry-After`, headers присутствуют; принудительная ошибка БД → generic 500 без stack/SQL/пути; лог не содержит name/email/message; map лимитера очищается | 1.2 | cc:TODO |
| 1.4 | `[Server]` `[lane:gate]` `[tdd:required]` Точка входа и конфиг: `PORT`, `DATABASE_PATH`, `RATE_LIMIT_*` из `process.env`, абсолютные пути от проекта, создание `data/`, graceful SIGINT/SIGTERM, статика `frontend/dist`, SPA fallback, понятная ошибка `EADDRINUSE` | Тест с fixture `dist`: `GET /` отдаёт HTML; `/data/leads.db` и `/leads.db` → 404; `/api/unknown` → JSON 404; повторный старт сохраняет строку; SIGINT закрывает server и DB | 1.2, 1.3 | cc:TODO |
| 1.5 | `[Export]` `[lane:gate]` `[tdd:required]` Локальный CSV-экспорт в `backend/src/scripts/exportLeads.ts`: `exports/leads-YYYY-MM-DD.csv`, колонки `id,name,email,message,createdAt`, UTF-8 BOM, RFC 4180, нейтрализация формул | Тесты: запятые/кавычки/переводы строк экранируются; `=1+1`, `+1`, `-1`, `@cmd` нейтрализуются; путь и имя файла корректны; `npm run export:leads` exit 0 | 1.1 | cc:TODO |

---

## Phase 2: Frontend

Purpose: русскоязычный конверсионный лендинг и доступная форма заявки.

| Task | 内容 | DoD | Depends | Status |
|------|------|-----|---------|--------|
| 2.1 | `[UI scaffold]` `[lane:gate]` `[tdd:skip:ui-scaffold]` Vite config (root `frontend`, `outDir: dist`, proxy `/api` → `http://127.0.0.1:<PORT>`, `strictPort`), `index.html` с `lang="ru"`, Tailwind browser CDN, meta/OG/favicon, React entry, esbuild `jsx: "automatic"` | `npm run build` exit 0; `frontend/dist/index.html` содержит `lang="ru"`, CDN-скрипт и root div; dev server на 5173 отвечает 200; `@vitejs/plugin-react` отсутствует в зависимостях | 0.1 | cc:TODO |
| 2.2 | `[Content]` `[lane:gate]` `[tdd:skip:content-markup]` Секции лендинга со связным русским демо-текстом в `frontend/src/content.ts`: hero, выгоды, оффер, CTA выше первого экрана + повторный CTA-якорь, footer с согласием и заглушкой политики | Build exit 0; нет lorem ipsum/TODO; CTA ведёт на `#lead-form`; ручная проверка 375/768/1280 без горизонтального скролла; весь текст меняется в одном файле | 2.1 | cc:TODO |
| 2.3 | `[Form]` `[lane:gate]` `[tdd:required]` Форма: поля, клиентский валидатор (unit-тесты), состояния idle/submitting/success/error, русские ошибки по полям, сохранение значений при ошибке, согласие + якорь политики, a11y (label, `aria-describedby`, `aria-live`, focus), скрытый honeypot, `requestId`, блокировка double-submit | `node --test frontend/test` PASS для валидатора; ручной чек-лист в браузере: idle→submitting→success, невалидные значения блокируются, ошибка сервера сохраняет значения, отправка только с клавиатуры, honeypot не фокусируется, focus виден; evidence `out/evidence/form-*` | 2.1, 2.2, 1.2 | cc:TODO |

---

## Phase 3: Verification & closeout

Purpose: доказать, что MVP работает end-to-end, и передать отчёт PM.

| Task | 内容 | DoD | Depends | Status |
|------|------|-----|---------|--------|
| 3.1 | `[Smoke]` `[lane:gate]` `[tdd:required]` E2E smoke: `npm run build`, старт на ephemeral port с temp DB, `GET /` + asset, health, valid/invalid POST, row count, honeypot 0 строк, cleanup | `npm run smoke` exit 0; evidence `out/evidence/smoke.log`; после завершения нет живых server/DB handles | 1.4, 2.3 | cc:TODO |
| 3.2 | `[Review]` `[lane:gate]` `[tdd:skip:review]` Security/scope review: headers, отсутствие PII в логах, БД/экспорт не отдаются, SQL-инъекция хранится как текст, экспорт безопасен, honeypot не вставляет, rate limit, allowlist, harness-файлы не тронуты | `git diff --stat` только разрешённые пути; `package.json` только allowlist; secret grep без совпадений; grep интерполяции SQL без совпадений; `dangerouslySetInnerHTML` отсутствует; harness-review verdict APPROVE или findings исправлены | 3.1 | cc:TODO |
| 3.3 | `[Docs]` `[lane:gate]` `[tdd:skip:docs-only]` README: Node 26, install, два терминала dev, build/start, env vars, export, retention/deletion, privacy placeholder, отсутствие CI; обновить `spec.md` при необходимости | README содержит все команды; каждая команда реально выполнена в 3.1/3.2; Open Decisions в `spec.md` актуальны | 3.1 | cc:TODO |
| 3.4 | `[Closeout]` `[lane:gate]` `[tdd:skip:release-prep]` Финальная проверка и handoff: повторить typecheck/test/build/smoke, зафиксировать `CI: NOT RUN` (нет remote), собрать completion report | `npm run typecheck && npm test && npm run build && npm run smoke` exit 0; evidence-файлы существуют; report содержит `CI: NOT RUN` с причиной | 3.2, 3.3 | cc:TODO |

---

## Pre-approval (approved 2026-12-05)

Файл: `.claude/state/plan-preapprovals.json` (`plan-preapproval.v2`).

- `npm install` из npm registry (external-send) — Phase 0 / 0.1, 0.2-spike.
- Install scripts better-sqlite3: prebuild download или локальная node-gyp
  сборка (external-send / local build) — Phase 0 / 0.1, 0.2-spike.
- Браузер загружает Tailwind browser build с cdn.jsdelivr.net (external-send) —
  Phase 2 / 2.1, 2.2.
- Создание/удаление временных тестовых БД в `os.tmpdir()` (destructive,
  строго temp) — Phase 1 / 0.2, 1.2, 3.1.
- Allowlist зависимостей, включая `@types/*` — Phase 0 / 0.1 (authorization,
  не входит в runtime preapproval schema).

Secret-read: нет. `.env` не читается; только `.env.example`.
`git push`: нет (remote отсутствует). Production-деплой: вне scope.

---

## Status Marker Legend

These markers are protocol values used by Harness tooling. Keep them unchanged
unless the project has tested parser aliases.

| Marker | Meaning |
|--------|---------|
| `pm:requested` | PM requested work |
| `cc:todo` | Not started by Claude Code |
| `cc:wip` | Claude Code is working |
| `cc:done` | Claude Code completed the task and is awaiting confirmation |
| `pm:approved` | PM confirmed completion |
| `pm:依頼中` | Compatibility alias for `pm:requested` |
| `cc:TODO` | Compatibility alias for `cc:todo` |
| `cc:WIP` | Compatibility alias for `cc:wip` |
| `cc:完了` | Claude Code completed the work (alias used in AGENTS.md) |
| `pm:確認済` | Compatibility alias for `pm:approved` |
| `cursor:依頼中` | Compatibility alias for `pm:requested` |
| `cursor:確認済` | Compatibility alias for `pm:approved` |
| `blocked` | Blocked; include the reason next to the task |

---

## Last Update

- **Updated at**: 2026-12-05
- **Last session owner**: Claude Code
- **Branch**: main

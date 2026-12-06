# Landing MVP

Одностраничный лендинг с формой заявки, Express API и локальной SQLite.

## Требования

- Node.js >= 26
- npm >= 11

## Установка

```bash
npm install
```

## Разработка

API и Vite запускаются в двух терминалах:

```bash
npm run dev:api
npm run dev:web
```

## Проверки

```bash
npm run typecheck
npm test
npm run build
npm run smoke
```

## Конфигурация

Скопируйте `.env.example` в `.env` и измените значения при необходимости.
Секреты не коммитятся.

## Экспорт заявок

```bash
npm run export:leads
```

## Ограничения

- Tailwind подключается через CDN и требует сеть.
- CI не настроен: проверки выполняются локально.
- Реальный оффер и юридический текст политики заменяются PM до публичного
  запуска.

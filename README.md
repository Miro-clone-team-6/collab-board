# CollabBoard

Онлайн-доска для совместной работы в реальном времени: бесконечный холст со стикерами, фигурами и
стрелками, на котором команда работает одновременно и видит курсоры друг друга.

Проект в начале разработки: собран каркас монорепозитория (Next.js + NestJS + PostgreSQL). Продуктовых фич пока нет. Что строим — [docs/product.md](./docs/product.md).

Стек: pnpm + Turborepo, Next.js 16 / React 19, NestJS 12, Prisma, PostgreSQL 16, TanStack Query, Biome.

## Быстрый старт

Нужны Node.js 26.x (версия задана в `.nvmrc`), pnpm 12.18.0 и PostgreSQL.

Установить и выбрать Node через nvm, затем установить pnpm (Corepack не входит в Node.js 26):

```bash
nvm install
nvm use
npm install --global pnpm@12.18.0
```

При работе с проектом переключать Node командой `nvm use`. Установка зависимостей требует Node.js 26.x
(`engines.node` и `engineStrict: true` в `pnpm-workspace.yaml`).

```bash
pnpm install

# переменные окружения
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
# Запишите в JWT_ACCESS_SECRET в корневом .env вывод openssl rand -base64 48.

pnpm infra:up      # PostgreSQL в Docker
pnpm db:migrate    # миграции
pnpm db:generate   # обновить Prisma Client после миграции
pnpm db:seed       # тестовые данные
pnpm dev           # сборка зависимых пакетов, web :3000, api :3001
```

Для запуска без Docker используйте локальный PostgreSQL и пропустите `pnpm infra:up`.
Укажите параметры подключения в корневом `.env` или `DATABASE_URL` в `apps/api/.env`.

| Что | Где |
|---|---|
| Web | http://localhost:3000 |
| API health | http://localhost:3001/api/v1/health |
| Swagger UI | http://localhost:3001/docs |

## Запуск всего стека в Docker

Создайте корневой `.env` из `.env.example` и заполните `JWT_ACCESS_SECRET`, как при локальном запуске.
Пример задаёт `ALLOWED_ORIGINS` для локального web. В production укажите публичный HTTPS-origin.

```bash
docker compose up --build -d --wait
```

Откройте http://localhost:3000/board. Порт 3000 обслуживает редактор, REST `/api/*`
и WebSocket `/board-sync`. Next.js направляет REST и WebSocket в NestJS внутри сети Compose.
API и PostgreSQL не публикуют порты на хосте.

Health check доступен по адресу http://localhost:3000/api/v1/health.
Проверка редактора в трёх вкладках описана в [инструкции синхронизации](docs/frontend/excalidraw-poc.md#запустить-и-проверить).

`pnpm infra:up` запускает только PostgreSQL и публикует его порт на `127.0.0.1`
для API и Prisma CLI, запущенных на хосте.

## Основные команды

```bash
pnpm dev:web             # только frontend
pnpm dev:api             # только backend
pnpm typecheck           # типы во всех workspaces
pnpm test                # все подключённые автономные тесты с результатами
pnpm lint                # Biome + Steiger (FSD) + ссылки в Markdown
pnpm lint:fix            # автоисправление Biome
pnpm lint:fsd            # только Steiger
pnpm lint:docs           # только ссылки в Markdown
pnpm infra:down
```

Полный список — `scripts` в [package.json](./package.json).

## Документация

| | |
|---|---|
| [docs/product.md](./docs/product.md) | Назначение и требования к продукту |
| [docs/architecture.md](./docs/architecture.md) | Границы приложений и правила зависимостей |
| [docs/decisions/](./docs/decisions/README.md) | Архитектурные решения и их статус |
| [docs/frontend/](./docs/frontend/README.md), [docs/backend/](./docs/backend/README.md) | Устройство приложений; статусы — внутри разделов |
| [docs/pull-request.md](./docs/pull-request.md) | Ветки, коммиты, PR |
| [docs/review.md](./docs/review.md) | Правила ревью |
| [AGENTS.md](./AGENTS.md) | Инструкции для AI-агентов |

Структура и правила ведения документации — в [docs/README.md](./docs/README.md).

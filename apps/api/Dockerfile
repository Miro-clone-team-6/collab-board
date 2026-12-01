# --- ЭТАП 0: базовая среда с Node.js 26 ---
FROM node:26-bookworm-slim AS base
WORKDIR /app

# --- ЭТАП 1: отбор пакетов для API ---
FROM base AS prepare
RUN npm install --global turbo@2.11.10

# Готовим сокращённый монорепозиторий
COPY . .
RUN turbo prune api --docker --out-dir=/pruned

# --- ЭТАП 2: системные зависимости ---
FROM base AS runtime

# OpenSSL для Prisma и доверенные сертификаты
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

# --- ЭТАП 3: подготовка манифестов и pnpm ---
FROM runtime AS manifests
# Отключаем установку Git-хуков
ENV HUSKY=0

# Манифесты для обеих установок зависимостей
COPY --from=prepare /pruned/json/ ./

# Версия pnpm из packageManager и права записи для node
RUN npm install --global "$(node -p 'require("./package.json").packageManager')" \
    && chown -R node:node /app

# --- ЭТАП 4: зависимости для сборки и миграций ---
FROM manifests AS dependencies

# Конфигурация и схема для генерации Prisma Client в postinstall
COPY --from=prepare --chown=node:node /pruned/full/apps/api/prisma.config.ts apps/api/
COPY --from=prepare --chown=node:node /pruned/full/apps/api/src/config/database-url.ts /pruned/full/apps/api/src/config/env-file.ts apps/api/src/config/
COPY --from=prepare --chown=node:node /pruned/full/apps/api/prisma/schema/ apps/api/prisma/schema/

# Безопасный юзер
USER node

# Устанавливаем зависимости и удаляем store и кэш pnpm в том же слое
RUN pnpm install --frozen-lockfile --store-dir=/tmp/pnpm-store \
    && rm -rf /tmp/pnpm-store "$HOME/.cache/pnpm"

# --- ЭТАП 5: сборка API ---
FROM dependencies AS build

# Исходники для сборки API и общих контрактов
COPY --from=prepare --chown=node:node /pruned/full/ ./
RUN pnpm build:api

# --- ЭТАП 6: мигратор ---
FROM dependencies AS migrator
ENV NODE_ENV=production

# SQL-миграции для Prisma CLI
COPY --from=prepare --chown=node:node /pruned/full/apps/api/prisma/migrations/ apps/api/prisma/migrations/

# Применение миграций
CMD ["pnpm", "db:migrate:deploy"]

# --- ЭТАП 7: зависимости для запуска API ---
FROM manifests AS production-dependencies
USER node

# Без postinstall: готовый Prisma Client берём из build
RUN pnpm install --frozen-lockfile --prod --ignore-scripts --filter 'api...' \
    --store-dir=/tmp/pnpm-store && rm -rf /tmp/pnpm-store

# --- ЭТАП 8: запуск API ---
FROM runtime AS api
ENV NODE_ENV=production

# Сохраняем структуру каталогов для ссылок pnpm
COPY --from=production-dependencies /app/node_modules/ ./node_modules/
COPY --from=production-dependencies /app/apps/api/node_modules/ ./apps/api/node_modules/
COPY --from=production-dependencies /app/packages/contracts/node_modules/ ./packages/contracts/node_modules/

# Собранные контракты и API с Prisma Client
COPY --from=build /app/packages/contracts/package.json ./packages/contracts/
COPY --from=build /app/packages/contracts/dist/ ./packages/contracts/dist/
COPY --from=build /app/apps/api/package.json ./apps/api/
COPY --from=build /app/apps/api/dist/ ./apps/api/dist/

WORKDIR /app/apps/api
USER node
# Порт приложения
EXPOSE 3001
# Запуск сервера
CMD ["node", "dist/main.js"]

# --- ЭТАП 0: базовая среда с Node.js 26 ---
FROM node:26-bookworm-slim AS base
WORKDIR /app

# --- ЭТАП 1: отбор пакетов для web ---
FROM base AS prepare
RUN npm install --global turbo@2.11.10

# Готовим сокращённый монорепозиторий
COPY . .
RUN turbo prune web --docker --out-dir=/pruned

# --- ЭТАП 2: установка зависимостей ---
FROM base AS dependencies
# Отключаем установку Git-хуков
ENV HUSKY=0

# Манифесты отдельно от исходников для кеширования зависимостей
COPY --from=prepare /pruned/json/ ./

# Версия pnpm из packageManager и права записи для node
RUN npm install --global "$(node -p 'require("./package.json").packageManager')" \
    && chown -R node:node /app

# Безопасный юзер
USER node
RUN pnpm install --frozen-lockfile

# --- ЭТАП 3: сборка standalone ---
FROM dependencies AS build

# Исходники для сборки
COPY --from=prepare --chown=node:node /pruned/full/ ./

# Внутренний адрес API для проксирования REST и WebSocket через Next.js
ARG API_INTERNAL_URL=http://api:3001
ENV API_INTERNAL_URL=${API_INTERNAL_URL}

# Собираем standalone и добавляем статику
RUN pnpm build:web \
    && cp -R apps/web/.next/static apps/web/.next/standalone/apps/web/.next/ \
    && if [ -d apps/web/public ]; then \
         cp -R apps/web/public apps/web/.next/standalone/apps/web/; \
       fi

# --- ЭТАП 4: запуск web ---
FROM base AS web
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000

# Готовый сервер с зависимостями и статикой
COPY --from=build --chown=node:node /app/apps/web/.next/standalone/ ./

USER node

# Порт приложения
EXPOSE 3000

# Запуск сервера
CMD ["node", "apps/web/server.js"]

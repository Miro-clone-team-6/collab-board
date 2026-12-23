# Архитектура

Монорепозиторий на pnpm workspaces и Turborepo: приложения `apps/web` и `apps/api`,
общий код — в `packages/`.

## Границы

```text
Браузер → Next.js ── HTTP /api/* ─────────────────→ NestJS /api/v1/* → PostgreSQL
                 └── WebSocket Upgrade /board-sync → NestJS /board-sync/ → BoardsModule
```

- Браузер использует origin Next.js для REST и Socket.IO. В Compose Next.js проксирует
  оба маршрута через внутреннюю сеть, а на хосте опубликован порт web.
  Доступ к PostgreSQL есть только у API.
- Общий код приложений находится в `packages/*`. Пакет `packages/contracts`
  содержит HTTP-схемы и контракты синхронизации досок. Пакеты не импортируют код из `apps/`.

## Зависимости

- Зависимость нужна в нескольких workspaces — её версия задаётся в `catalog`
  в `pnpm-workspace.yaml`, а в `package.json` пишется `"catalog:"`.
- У новой зависимости есть install-скрипт — `pnpm install` падает с `ERR_PNPM_IGNORED_BUILDS`
  и добавляет её в `allowBuilds` в `pnpm-workspace.yaml`. Там поставить `true`, если скрипт
  нужен для работы, или `false` с комментарием, почему не нужен.

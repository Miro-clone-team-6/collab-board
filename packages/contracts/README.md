# Общие контракты

Пакет содержит Zod-схемы и выведенные из них типы для HTTP healthcheck и
синхронизации досок. Протокол досок находится в `src/board-sync/`: схемы
запросов, снимков, правок и ACK, а также типы клиентских и серверных событий.

`BoardElementSchema` проверяет только строковый `id` и логический `isDeleted`.
Остальные поля сохраняются как есть, поэтому успешный
парсинг гарантирует только эту часть структуры `ExcalidrawElement`. Приведение
к `ExcalidrawElement` на границе редактора действует только при проверке типов
TypeScript. Данные в рантайме остаются без дополнительной проверки.

Устройство и подключение к Nest — в [backend](../../docs/backend/backend-structure.md#http-контракты).
Решение для HTTP описано в [ADR 0003-shared-contracts](../../docs/decisions/0003-shared-contracts.md).
Сообщения редактора описаны в [протоколе синхронизации](../../docs/frontend/excalidraw-poc.md#realtime-для-collab-board).

Команды из корня репозитория:

```bash
pnpm build:contracts
pnpm --filter @packages/contracts dev
pnpm exec turbo run test --filter=@packages/contracts
```

Последняя команда собирает пакет и запускает только его тесты. Корневой
`pnpm test` также включает этот набор.

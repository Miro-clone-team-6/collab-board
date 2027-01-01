# План реализации: Приглашения по ссылке и участники доски

**Ветка**: `feat/65-board-invites` | **Дата**: 2026-12-28 | **Спецификация**: [spec.md](spec.md)

**Входные данные**: Спецификация фичи из `/specs/065-board-invites/spec.md`

## Краткое описание

Семь эндпоинтов в модуле `boards`: ссылки-приглашения, их принятие и управление участниками. Права проверяет `BoardAccessService`, записи сериализуются замком строки доски, открытые соединения отключаются через `BoardAccessChanges`. В схему добавляется колонка `board_members.version`, зависимости не меняются.

## Технический контекст

**Язык/Версия**: TypeScript, Node.js из `.nvmrc`

**Основные зависимости**: NestJS, Prisma, Zod (`nestjs-zod`), Socket.IO; новых нет

**Хранилище данных**: PostgreSQL; одна миграция (`board_members.version`)

**Тестирование**: `node:test`; PostgreSQL в отдельном контейнере; `socket.io-client`

**Целевая платформа**: Linux-сервер

**Тип проекта**: веб-сервис в монорепозитории

**Цели по производительности**: отдельных нет

**Ограничения**: ожидание замка не дольше 2 с; отзыв доступа действует в пределах одного экземпляра API

**Масштаб/Объём**: списки без пагинации

## Проверка Конституции (Constitution Check)

| Принцип | Как выполняется | Итог |
| --- | --- | --- |
| I. Границы и контракты | Zod-схемы в `packages/contracts`, DTO и Swagger выводятся из них | Пройден |
| II. Frontend | Фронт не меняется | Не применим |
| III. Backend и доступ | Глобальные guards; права на HTTP и WebSocket; репозитории; изменение схемы идет SQL-миграцией. Приглашение участвует только в accept, дальше доступ на всех путях определяет участие | Пройден |
| IV. Realtime | Инвалидация сокетов локальна для процесса | **Отклонение**, см. ниже |
| V. Фоновые задачи и ИИ | Тяжелых операций нет | Не применим |
| VI. Тестирование | Test-first, настоящая PostgreSQL, английские названия тестов | Пройден |
| Документация | Обновляется `docs/backend/board-access.md` | Пройден |

Повторная проверка после проектирования: новых отклонений нет.

## Структура проекта

### Документация (по данной фиче)

```text
specs/065-board-invites/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/http-api.md
├── checklists/requirements.md
└── tasks.md                    # /speckit-tasks
```

### Исходный код

```text
packages/contracts/
├── src/boards/invite.ts                    # новый
├── src/boards/member.ts                    # новый
├── src/auth/error-code.ts                  # +3 кода
├── src/index.ts                            # экспорты
└── test/invites.test.mjs, members.test.mjs # тесты схем

apps/api/src/
├── errors/application-error-statuses.ts    # +3 статуса
└── modules/boards/
    ├── board-transaction.ts                # новый: замок доски, таймауты (из boards.repository.ts)
    ├── boards.repository.ts                # использует board-transaction.ts
    ├── board-access.service.ts             # +manageAccess
    ├── boards.module.ts                    # регистрация
    ├── invite-token.ts                     # новый: генерация и хэш
    ├── invites.controller.ts               # новый: /boards/:id/invites и /invites/accept
    ├── invites.service.ts                  # новый
    ├── invites.repository.ts               # новый
    ├── members.controller.ts               # новый
    ├── members.service.ts                  # новый
    ├── members.repository.ts               # новый
    ├── dto/                                # DTO из контрактов
    └── errors/                             # invite-not-found, member-not-found, member-conflict

apps/api/
├── package.json                            # test:boards:postgres берет все *.postgres.test.mjs
├── test/invites.http.test.mjs, members.http.test.mjs  # 401, 400, Origin, Swagger
├── test/members.repository.test.mjs        # неподтвержденный COMMIT
├── test/integration/board-fixtures.mjs     # общие помощники
└── test/integration/invites.postgres.test.mjs, members.postgres.test.mjs

docs/backend/board-access.md                # права, отзыв доступа
```

**Решение по структуре**: модуль `boards` не делится, потому что права и инвалидация сокетов уже в нем. Два контроллера на один префикс не нужны: `invites.controller.ts` объявляет полные пути.

## Ключевые решения

Подробности в [research.md](research.md), гонки в [data-model.md](data-model.md).

### Принятие приглашения

1. Найти приглашение по хэшу без замка, только чтобы узнать `boardId`. Нет — `INVITE_NOT_FOUND`.
2. Открыть транзакцию и заблокировать неудаленную доску `FOR UPDATE`. Нет — `INVITE_NOT_FOUND`.
3. Перечитать приглашение: не отозвано и не просрочено.
4. Если вызывающий владелец или уже участник, ничего не писать. Иначе создать участие с `inviteId`.
5. Вернуть `BoardCard` с фактической ролью.

Фильтра по участию в шаге 2 нет: вызывающий еще не участник. Заблокировать доску так может только обладатель существующего секрета.

### Операции владельца

Тот же замок, что в `BoardsRepository.update` (с фильтром по участию, чтобы посторонний не блокировал чужую доску), затем `requireAccess(..., "manageAccess")`, затем действие. Приглашение и участник всегда ищутся вместе с `boardId`.

### Смена роли и удаление участника

Смена роли сначала сверяет `version` участника (R10). `beginChange(boardId, userId)` перед записью, `finishChange` после транзакции; при неподтвержденном COMMIT соединения тоже отключаются.

## Порядок реализации (test-first)

Каждая история: заглушки контрактов и маршрутов (`501`) → тесты → проверка, что падают на `assert` → ревью тестов → реализация → рефакторинг.

0. Подготовка: расширить `test:boards:postgres`; вынести `board-transaction.ts` на зеленых существующих тестах.
1. US1: создание и принятие.
2. US2: список и отзыв.
3. US3: участники и отключение соединений.
4. Swagger, `docs/backend/board-access.md`, прогон [quickstart.md](quickstart.md).

Гонки воспроизводятся детерминированно: тест удерживает замок доски и ждет, пока вторая транзакция окажется заблокированной (`pg_blocking_pids`), как в `test/integration/boards.postgres.test.mjs`. Два исключения:

- **Порядок двух ждущих** («сначала A, потом B»): B встает в очередь за A, а не за держателем замка. Помощник сначала дожидается блокировки A держателем, затем блокировки B держателем или A.
- **`board.join` во время смены роли**: замок доски остановил бы операцию до `beginChange`. Тест держит `FOR SHARE` на строке участника, и операция останавливается на `UPDATE`/`DELETE` уже после `beginChange`. Поэтому репозиторий участников не берет `FOR UPDATE` на эту строку до `beginChange`.

Замок в тесте освобождается раньше `lock_timeout` (2 с), кроме сценариев `BOARD_BUSY`.

Заглушки с `501` нужны потому, что отсутствующий маршрут отвечает `404`, и тесты на отказ прошли бы без реализации.

## Отслеживание сложности (Complexity Tracking)

| Нарушение | Зачем необходимо | Более простая альтернатива отклонена по причине |
|-----------|------------------|------------------------------------------------|
| IV: состояние отзыва доступа в памяти одного процесса | FR-013 опирается на существующий `BoardAccessChanges` | Распределенная инвалидация требует Redis, это issue #72 |

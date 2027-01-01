# Задачи: Приглашения по ссылке и участники доски

**Входные данные**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/http-api.md](contracts/http-api.md), [quickstart.md](quickstart.md)

**Тесты**: обязательны, строго test-first (FR-016). Названия тестов на английском.

## Формат: `[ID] [P?] [Story] Описание`

`[P]` — можно параллельно (другие файлы, нет зависимостей). `[US1]`–`[US3]` — история из спецификации.

## Правила выполнения

- Задача **СТОП** — шлюз ревью. Ее отмечает только ревьюер. Агент останавливается и ждет.
- После одобрения тестов они не меняются, не пропускаются и не ослабляются. Если тест кажется неверным, агент останавливается и объясняет.
- Пути без префикса — от `apps/api/`.
- Тесты берут готовый `dist`: перед прогоном `pnpm --filter api... build`.
- Заглушка маршрута отвечает `501`. Заглушка схемы — `z.looseObject({})`: принимает всё, поэтому тесты на отказ падают.
- Ничего не коммитить и не отправлять без просьбы.

---

## Фаза 1: Подготовка

- [X] T001 Прогнать `pnpm typecheck && pnpm lint && pnpm test && pnpm --filter api... build && pnpm --filter api test:boards:postgres` (скрипты в `package.json`) и записать исходный результат; при падении остановиться

---

## Фаза 2: Основа (блокирует все истории)

**Цель**: общая транзакция доски, общие помощники тестов и запуск новых тестов в CI. Поведение не меняется.

- [X] T002 Заменить в `apps/api/package.json` скрипт `test:boards:postgres` на запуск всех `test/integration/*.postgres.test.mjs` и убедиться, что шаг `Board PostgreSQL integration tests` в `.github/workflows/pr-checks.yml` менять не нужно
- [X] T003 Вынести `fixture`, `backendPid`, `trackTransaction`, `waitForLock` из `test/integration/boards.postgres.test.mjs` в `test/integration/board-fixtures.mjs` без изменения проверок; там же добавить помощник очереди из двух ждущих транзакций (plan.md «Порядок реализации»)
- [X] T004 Вынести транзакцию с замком доски, `lock_timeout` и `isWriteTimeout` из `src/modules/boards/boards.repository.ts` в `src/modules/boards/board-transaction.ts`, сохранив порядок SQL (research.md R3)
- [X] T005 Прогнать существующие тесты; все зеленые без правок в `test/boards.repository.test.mjs` и проверках `test/integration/boards.postgres.test.mjs`
- [x] T006 **СТОП**: ревью diff фазы 2 (`src/modules/boards/board-transaction.ts`, `boards.repository.ts`, тестовые помощники)

---

## Фаза 3: US1 — пригласить по ссылке и принять (P1) 🎯 MVP

**Цель**: владелец создает ссылку, вошедший пользователь принимает ее.

**Независимый тест**: второй пользователь после accept видит доску с ролью из ссылки.

### Заглушки

- [X] T007 [US1] Добавить схемы-заглушки `BoardInviteSchema`, `CreateBoardInviteRequestSchema`, `CreatedBoardInviteSchema`, `AcceptBoardInviteRequestSchema` в `packages/contracts/src/boards/invite.ts`, экспортировать из `packages/contracts/src/index.ts`
- [X] T008 [US1] Добавить маршруты-заглушки `POST /boards/:id/invites` и `POST /invites/accept` (ответ `501`) в `src/modules/boards/invites.controller.ts`, DTO в `src/modules/boards/dto/`, регистрацию в `src/modules/boards/boards.module.ts`

### Тесты (сначала, должны падать)

- [X] T009 [P] [US1] Тесты схем в `packages/contracts/test/invites.test.mjs`: роль только `editor`/`viewer`; `expiresInDays` 1/7/30, по умолчанию 7; лишние поля отклоняются; `BoardInviteSchema` содержит `status` `active`/`expired`/`revoked` и отбрасывает `tokenHash`; `token` длиной 1–200 (FR-001, FR-002)
- [X] T010 [P] [US1] HTTP-тесты без БД в `test/invites.http.test.mjs`: `401` без токена, `403` при чужом Origin, `400` на неверное тело и UUID, оба маршрута есть в `/docs-json` (FR-015, FR-017)
- [X] T011 [US1] Тесты создания в `test/integration/invites.postgres.test.mjs`: секрет не короче 256 бит (43 символа base64url), два секрета различаются; в БД только SHA-256; срок 1/7/30 и 7 по умолчанию; в ответе `status: "active"`; `editor`/`viewer` получают `403`, посторонний `404`, доска в корзине `404`, строк не появляется (FR-001–FR-003)
- [X] T012 [US1] Тесты принятия там же: роль из ссылки; доска в списке; второй пользователь тоже входит; повтор дает `200` без дубля; роль и `inviteId` не меняются; владелец не попадает в `board_members` (FR-004–FR-006)
- [X] T013 [US1] Тесты отказа там же: неизвестный, неверного формата, отозванный (через `revokedAt` в БД), просроченный (через `expiresAt`), `expiresAt = NULL`, удаленная доска — одинаковый `404 INVITE_NOT_FOUND` и нет участия; отозванная ссылка дает тот же ответ имеющемуся участнику. В каждом сценарии сначала проверить, что рабочая ссылка принимается (FR-007, FR-008)
- [X] T014 [US1] Тесты гонок там же через удержание замка и `waitForLock`: два accept одного пользователя; accept против удаления доски в обоих порядках (помощник очереди); отзыв и истечение срока, пока accept ждет замок, дают `404 INVITE_NOT_FOUND`; замок дольше 2 с дает `503 BOARD_BUSY` без изменений (FR-019, data-model.md «Гонки»)
- [X] T015 [US1] Тест там же: хэш не попадает в ответ создания; секрет и хэш не попадают в ответы accept, тексты ошибок и вывод логгера при создании и принятии (FR-003)
- [X] T016 [US1] Прогнать T009–T015 и привести для каждого теста результат и причину падения. Падения только на `assert`. Отдельно перечислить тесты, зеленые уже на заглушках (ожидаемо: `401`, `403` Origin, маршрут в `/docs-json`)
- [ ] T017 [US1] **СТОП**: ревью тестов `test/invites.http.test.mjs`, `test/integration/invites.postgres.test.mjs`, `packages/contracts/test/invites.test.mjs`

### Реализация

- [X] T018 [P] [US1] Заполнить схемы в `packages/contracts/src/boards/invite.ts` по contracts/http-api.md
- [X] T019 [P] [US1] Генерация и хэш секрета в `src/modules/boards/invite-token.ts`; хранимое поле — data-model.md `BoardInvite.tokenHash` (research.md R1)
- [X] T020 [US1] Добавить код `INVITE_NOT_FOUND` в `packages/contracts/src/auth/error-code.ts`, статус в `src/errors/application-error-statuses.ts`, класс в `src/modules/boards/errors/invite-not-found.error.ts`
- [X] T021 [US1] Добавить действие `manageAccess` в `src/modules/boards/board-access.service.ts` (research.md R6)
- [X] T022 [US1] Создание и принятие в `src/modules/boards/invites.repository.ts` на `board-transaction.ts`; поля по data-model.md `BoardInvite.id`, `BoardInvite.boardId`, `BoardInvite.tokenHash`, `BoardInvite.role`, `BoardInvite.createdById`, `BoardInvite.expiresAt`, `BoardInvite.revokedAt`, `BoardInvite.createdAt`, `BoardMember.boardId`, `BoardMember.userId`, `BoardMember.role`, `BoardMember.inviteId`, `BoardMember.createdAt`
- [X] T023 [US1] Правила в `src/modules/boards/invites.service.ts`: вычисление `status` из `BoardInvite.expiresAt` и `BoardInvite.revokedAt` (data-model.md «Состояния»); порядок шагов из plan.md «Принятие приглашения», срок проверяется после замка (research.md R7)
- [X] T024 [US1] Заменить заглушки в `src/modules/boards/invites.controller.ts`, описать ответы в Swagger
- [X] T025 [US1] Прогнать тесты US1 и существующие: все зеленые; `git diff` одобренных тестов пуст
- [X] T026 [US1] Рефакторинг файлов US1 в `src/modules/boards/` при зеленых тестах
- [X] T027 [US1] Проверка мутацией в `src/modules/boards/invites.service.ts`: по очереди убрать проверку прав, отзыва, срока и существующего участия; соответствующий тест должен падать; вернуть код и показать результаты
- [ ] T028 [US1] **СТОП**: ревью кода US1 (`src/modules/boards/`, `packages/contracts/src/`)

---

## Фаза 4: US2 — видеть и отзывать ссылки (P2)

**Цель**: владелец видит ссылки и выключает их.

**Независимый тест**: после отзыва новый пользователь не присоединяется.

### Заглушки

- [X] T029 [US2] Добавить заглушки `BoardInviteListResponseSchema`, `BoardInviteParamsSchema` в `packages/contracts/src/boards/invite.ts` и экспорт в `packages/contracts/src/index.ts`
- [X] T030 [US2] Добавить маршруты-заглушки `GET /boards/:id/invites` и `DELETE /boards/:id/invites/:inviteId` в `src/modules/boards/invites.controller.ts`

### Тесты (сначала, должны падать)

- [X] T031 [P] [US2] Тесты схем в `packages/contracts/test/invites.test.mjs`: список из `BoardInviteSchema` без `token` и `tokenHash`, параметры — два UUID
- [X] T032 [P] [US2] HTTP-тесты в `test/invites.http.test.mjs`: `401`, `403` Origin, `400`, маршруты в `/docs-json` (FR-015, FR-017)
- [X] T033 [US2] Тесты в `test/integration/invites.postgres.test.mjs`: порядок списка и состояния; секретов нет; отзыв, повторный отзыв не меняет `revokedAt`; отзыв просроченной дает `revoked`; `editor`/`viewer` `403`, посторонний и доска в корзине `404`; чужая `inviteId` через свою доску — `404 INVITE_NOT_FOUND` (FR-009)
- [X] T034 [US2] Тесты там же: после отзыва новый пользователь получает `404`, вошедшие сохраняют роль; после восстановления доски (очистить `deletedAt`) действующая ссылка работает и отзывается (FR-008, FR-010, FR-018)
- [X] T035 [US2] Тесты гонок там же: revoke раньше accept и accept раньше revoke (помощник очереди); занятый замок дает `503` без изменений (FR-019)
- [X] T036 [US2] Прогнать T031–T035, показать причины падений; отдельно отметить тесты, зеленые благодаря US1 или заглушкам
- [ ] T037 [US2] **СТОП**: ревью тестов US2 в `test/integration/invites.postgres.test.mjs`

### Реализация

- [X] T038 [US2] Заполнить схемы списка и параметров в `packages/contracts/src/boards/invite.ts`, DTO в `src/modules/boards/dto/`
- [X] T039 [US2] Список и отзыв в `src/modules/boards/invites.repository.ts`: фильтр по data-model.md `BoardInvite.boardId`; `status` — той же функцией, что в US1
- [X] T040 [US2] Правила и маршруты в `src/modules/boards/invites.service.ts` и `invites.controller.ts`, ответы в Swagger
- [X] T041 [US2] Прогнать все тесты, отрефакторить файлы `src/modules/boards/invites.*`; мутацией убрать проверку прав и фильтр по `boardId`, тесты должны падать
- [ ] T042 [US2] **СТОП**: ревью кода US2 в `src/modules/boards/`

---

## Фаза 5: US3 — управлять участниками (P3)

**Цель**: владелец меняет роли и удаляет участников с немедленным действием.

**Независимый тест**: участник, созданный прямо в БД, после понижения не может менять доску, после удаления не видит ее.

### Заглушки

- [X] T043 [US3] Добавить заглушки `BoardMemberSchema`, `BoardMemberListResponseSchema`, `UpdateBoardMemberRequestSchema`, `BoardMemberParamsSchema` в `packages/contracts/src/boards/member.ts` и экспорт в `packages/contracts/src/index.ts`
- [X] T044 [US3] Добавить маршруты-заглушки `GET /boards/:id/members`, `PATCH` и `DELETE /boards/:id/members/:userId` в `src/modules/boards/members.controller.ts`, регистрацию в `boards.module.ts`

### Тесты (сначала, должны падать)

- [X] T045 [P] [US3] Тесты схем в `packages/contracts/test/members.test.mjs`: поля участника без email, в `PATCH` только `editor`/`viewer`, лишние поля отклоняются
- [X] T046 [P] [US3] HTTP-тесты в `test/members.http.test.mjs`: `401`, `403` Origin, `400`, маршруты в `/docs-json` (FR-015, FR-017)
- [X] T047 [US3] Тесты в `test/integration/members.postgres.test.mjs`: список видят все участники, порядок и поля без email; посторонний и доска в корзине `404` (FR-011)
- [X] T048 [US3] Тесты там же: смена и удаление только владельцем; `viewer`/`editor` `403` и роли не меняются; изменение или удаление владельца `403`; не участник `404 MEMBER_NOT_FOUND`; повторный `DELETE` `404` (FR-012, FR-014)
- [X] T049 [US3] Тесты с `socket.io-client` там же: понижение отключает только этого участника, после rejoin `patch` запрещен; удаленный получает `not-found`; та же роль не отключает; `viewer` не меняет сцену и не переименовывает (FR-013, FR-014, SC-005)
- [X] T050 [US3] Тесты гонок там же: две смены роли; смена против удаления; accept против удаления в обоих порядках и против смены роли; `board.join` во время смены (тест держит `FOR SHARE` на строке участника); порядки задаются помощником очереди; занятый замок `503` без изменений (FR-019, data-model.md «Гонки»)
- [X] T051 [P] [US3] Тест неподтвержденного COMMIT с подменой клиента в `test/members.repository.test.mjs`: соединения участника отключаются (research.md R4)
- [X] T052 [US3] Прогнать T045–T051, показать причины падений и отдельно тесты, зеленые на заглушках
- [ ] T053 [US3] **СТОП**: ревью тестов US3 (`test/integration/members.postgres.test.mjs`, `test/members.*.test.mjs`)

### Реализация

- [X] T054 [US3] Заполнить схемы в `packages/contracts/src/boards/member.ts`, DTO в `src/modules/boards/dto/`
- [X] T055 [US3] Добавить `MEMBER_NOT_FOUND` в `packages/contracts/src/auth/error-code.ts`, `src/errors/application-error-statuses.ts`, `src/modules/boards/errors/member-not-found.error.ts`
- [X] T056 [US3] Чтение, смена и удаление в `src/modules/boards/members.repository.ts`; поля по data-model.md `BoardMember.boardId`, `BoardMember.userId`, `BoardMember.role`, `BoardMember.createdAt`
- [X] T057 [US3] Правила и `BoardAccessChanges` в `src/modules/boards/members.service.ts` (research.md R4); до `beginChange` не брать `FOR UPDATE` на строку участника
- [X] T058 [US3] Заменить заглушки в `src/modules/boards/members.controller.ts`, ответы в Swagger
- [X] T059 [US3] Прогнать все тесты, отрефакторить файлы `src/modules/boards/members.*`; мутацией убрать `beginChange` и проверку прав, тесты должны падать
- [ ] T060 [US3] **СТОП**: ревью кода US3 в `src/modules/boards/`

---

## Фаза 6: Завершение

- [X] T061 [P] Обновить `docs/backend/board-access.md`: приглашения, управление участниками, отзыв доступа, ограничение одним экземпляром API
- [X] T062 Пройти `specs/065-board-invites/quickstart.md` через Swagger и записать результаты
- [X] T063 Прогнать `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm --filter api test:boards:postgres` (скрипты в `package.json`)
- [X] T064 Ревью своего diff по `.agents/skills/collab-review/SKILL.md`; в заметки для PR внести отклонение от принципа IV (plan.md «Complexity Tracking»)

---

## Зависимости и порядок выполнения

```text
Фаза 1 → Фаза 2 → US1 → US2 → US3 → Фаза 6
```

- US2 опирается на создание и принятие из US1.
- US3 опирается на US1 только в гонках с accept; участников для остальных тестов создают в БД.
- Внутри истории: заглушки → тесты → Red → **СТОП** → реализация → Green → рефакторинг → **СТОП**.
- Истории делят файлы, поэтому параллельно не выполняются.

### Возможности параллелизации

| История | Параллельно |
| --- | --- |
| US1 | T009 и T010; T018 и T019 |
| US2 | T031 и T032 |
| US3 | T045, T046 и T051 |

## Стратегия реализации

**MVP**: фазы 1–3. После T028 ссылками уже можно делиться, но отозвать их через API нельзя, поэтому в `develop` это отдельно от US2 не стоит отдавать. Дальше US2, затем US3.

Один запуск `/speckit-implement` — до ближайшего **СТОП**.

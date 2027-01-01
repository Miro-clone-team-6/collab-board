# Контракт HTTP

Префикс `/api/v1`. Все маршруты требуют Bearer-токен. Небезопасные методы проверяет `TrustedOriginGuard`.

## Схемы (`packages/contracts/src/boards/`)

| Схема | Форма |
| --- | --- |
| `BoardInviteRoleSchema` | `"editor" \| "viewer"` |
| `CreateBoardInviteRequestSchema` | strict `{ role, expiresInDays?: 1 \| 7 \| 30 }`, по умолчанию 7 |
| `BoardInviteSchema` | `{ id, role, status: "active" \| "expired" \| "revoked", createdAt, expiresAt, revokedAt: datetime \| null }` |
| `BoardInviteListResponseSchema` | `BoardInvite[]` |
| `CreatedBoardInviteSchema` | `BoardInvite` + `{ token: string }` |
| `AcceptBoardInviteRequestSchema` | strict `{ token: string (1–200) }` |
| `BoardMemberSchema` | `{ userId, name, avatarUrl: string \| null, role: "owner" \| "editor" \| "viewer", version: uuid \| null }`, у владельца `null` |
| `BoardMemberListResponseSchema` | `BoardMember[]` |
| `UpdateBoardMemberRequestSchema` | strict `{ role: "editor" \| "viewer", version: uuid }` |
| `BoardInviteParamsSchema` | strict `{ id: uuid, inviteId: uuid }` |
| `BoardMemberParamsSchema` | strict `{ id: uuid, userId: uuid }` |

Даты: ISO 8601 UTC. UUID в параметрах приводятся к нижнему регистру, как в `BoardParamsSchema`.
Новые коды в `auth/error-code.ts`: `INVITE_NOT_FOUND`, `MEMBER_NOT_FOUND`, `MEMBER_CONFLICT`.

## Эндпоинты

| Метод и путь | Кто | Тело | Успех | Ошибки |
| --- | --- | --- | --- | --- |
| `POST /boards/:id/invites` | owner | `CreateBoardInviteRequest` | 201 `CreatedBoardInvite` | 400, 401, 403, 404, 503 |
| `GET /boards/:id/invites` | owner | — | 200 `BoardInviteListResponse` | 400, 401, 403, 404 |
| `DELETE /boards/:id/invites/:inviteId` | owner | — | 204 | 400, 401, 403, 404, 503 |
| `POST /invites/accept` | вошедший | `AcceptBoardInviteRequest` | 200 `BoardCard` | 400, 401, 403, 404, 429, 503 |
| `GET /boards/:id/members` | owner, editor, viewer | — | 200 `BoardMemberListResponse` | 400, 401, 404 |
| `PATCH /boards/:id/members/:userId` | owner | `UpdateBoardMemberRequest` | 200 `BoardMember` | 400, 401, 403, 404, 409, 503 |
| `DELETE /boards/:id/members/:userId` | owner | — | 204 | 400, 401, 403, 404, 503 |

`403` на небезопасных методах также означает недоверенный `Origin`. Коды ошибок: R5 в [research.md](../research.md).

## Поведение

- Список приглашений: `createdAt DESC, id ASC`.
- Список участников: сначала владелец, затем `createdAt ASC, userId ASC`.
- `PATCH` с текущей ролью: `200` без отключения соединений, версия не проверяется и не меняется.
- `PATCH` с новой ролью и устаревшей `version`: `409 MEMBER_CONFLICT`, ничего не меняется.
- Повторный `DELETE` приглашения: `204`. Повторный `DELETE` участника: `404`.
- `accept` возвращает **фактическую** роль вызывающего, она может отличаться от роли ссылки.
- `token` есть только в ответе на создание.
- Без действительного Bearer-токена все семь маршрутов дают `401`.
- `503 BOARD_BUSY`: запрос можно повторить (FR-019).

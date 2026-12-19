---
apply: always
---

# NestJS and Prisma Guidelines

Applies to `apps/api`. Structure: `docs/backend/backend-structure.md`,
errors: `docs/backend/error-handling.md`.

## Modules
- One area of responsibility per module in `src/modules/<name>/`
- Controller (HTTP) → service (use case) → repository (Prisma); no business logic in controllers
- A repository or interface appears when it is needed, not in advance
- Dependencies come through the constructor; no circular module dependencies

## Boundaries
- Every input is validated: DTOs are built from `packages/contracts` schemas
- Responses are serialized by schema; database models are not returned as is
- Cross-cutting concerns use pipes, guards, interceptors and filters

## Access and security
- Routes are closed by default; `@Public()` is a deliberate exception
- Authorization checks the specific resource (is this user's board), not only authentication
- Rate limit sensitive routes
- No secrets, tokens or internal details in logs and responses
- WebSocket gateways check access themselves: HTTP guards do not cover them

## Errors
- Expected errors extend `ApplicationError` with a stable `code`
- 5xx responses carry no internal details

## Database
- One `PrismaClient`
- No queries in loops (N+1); use relations, `in` or bulk operations
- `select` only needed fields; lists are paginated
- Related writes run in a transaction; uniqueness is enforced by the database
- A schema change comes with a migration; add indexes for new query filters

## Testing
- Follow `docs/tests.md`; constraints and transactions are tested with a real database

## Sources
- [NestJS documentation](https://docs.nestjs.com/)
- [Prisma: query optimization](https://www.prisma.io/docs/orm/prisma-client/queries/query-optimization-performance)

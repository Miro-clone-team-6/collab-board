import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { User } from "../../../generated/prisma/client.js";
import type { AuthenticatedRequest } from "../types/authenticated-request.js";

// Работает на любом маршруте без @Public(): там глобальный AccessTokenGuard
// кладёт пользователя в запрос. На публичном маршруте в параметре undefined.
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): User =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);

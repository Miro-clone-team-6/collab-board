import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { User } from "../../../generated/prisma/client.js";
import type { AuthenticatedRequest } from "../types/authenticated-request.js";

// Работает только вместе с AccessTokenGuard: без него в параметре undefined.
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): User =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);

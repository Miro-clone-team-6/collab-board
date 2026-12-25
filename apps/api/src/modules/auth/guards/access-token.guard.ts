import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { AccessTokenService } from "../access-token.service.js";
import { IS_PUBLIC_KEY } from "../decorators/public.decorator.js";
import type { AuthenticatedRequest } from "../types/authenticated-request.js";

function readBearerToken(header: string | undefined): string | null {
  if (header === undefined) return null;

  const [scheme, value] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !value) return null;

  return value;
}

// Глобальный (APP_GUARD): закрыто всё, что не помечено @Public().
@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly accessTokens: AccessTokenService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // BoardSyncGateway проверяет access-токен при подключении Socket.IO.
    if (context.getType() !== "http") return true;

    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic === true) return true;

    const request = context.switchToHttp().getRequest<Request>();

    const token = readBearerToken(request.headers.authorization);
    if (token === null) throw new UnauthorizedException();

    const { user } = await this.accessTokens.authenticate(token);
    if (user === null) throw new UnauthorizedException();

    (request as AuthenticatedRequest).user = user;
    return true;
  }
}

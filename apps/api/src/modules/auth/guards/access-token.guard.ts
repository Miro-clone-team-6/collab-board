import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import type { Request } from "express";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { IS_PUBLIC_KEY } from "../decorators/public.decorator.js";
import type { AuthenticatedRequest } from "../types/authenticated-request.js";

interface AccessTokenPayload {
  sub: string;
}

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
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // WebSocket-шлюзы получают глобальные guard'ы тоже, но читают токен из
    // рукопожатия, а не из заголовка запроса. Авторизация сокетов — отдельная
    // задача: здесь они пропускаются явно, а не падают на чужом контексте.
    if (context.getType() !== "http") return true;

    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic === true) return true;

    const request = context.switchToHttp().getRequest<Request>();

    const token = readBearerToken(request.headers.authorization);
    if (token === null) throw new UnauthorizedException();

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException();
    }

    // Access-токен на сервере не хранится, поэтому пользователь читается на
    // каждом запросе: удалённый аккаунт теряет доступ сразу, не через 15 минут.
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (user === null) throw new UnauthorizedException();

    (request as AuthenticatedRequest).user = user;
    return true;
  }
}

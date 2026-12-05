import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { Request } from "express";
import { PrismaService } from "../../../prisma/prisma.service.js";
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

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();

    const token = readBearerToken(request.headers.authorization);
    if (token === null) throw new UnauthorizedException();

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      // Истёкший и подделанный токен для клиента неразличимы: оба 401.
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

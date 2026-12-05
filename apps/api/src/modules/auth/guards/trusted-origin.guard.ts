import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from "@nestjs/common";
import type { ConfigType } from "@nestjs/config";
import type { Request } from "express";
import { httpConfig } from "../../../config/http.config.js";

// Эндпоинты, работающие по refresh-куке, защищены от CSRF атрибутом SameSite.
// При AUTH_COOKIE_CROSS_SITE кука уходит с SameSite=None, и этой защиты больше
// нет: остаётся Origin, который браузер подставляет сам и подделать не может.
@Injectable()
export class TrustedOriginGuard implements CanActivate {
  constructor(@Inject(httpConfig.KEY) private readonly http: ConfigType<typeof httpConfig>) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    const origin = request.get("origin");
    // Запроса без Origin из браузера в кросс-сайтовом сценарии не бывает:
    // это curl или серверный клиент, и CSRF там не при чём.
    if (origin === undefined) return true;

    const own = `${request.protocol}://${request.get("host")}`;
    if (origin === own || this.http.allowedOrigins.includes(origin)) return true;

    throw new ForbiddenException();
  }
}

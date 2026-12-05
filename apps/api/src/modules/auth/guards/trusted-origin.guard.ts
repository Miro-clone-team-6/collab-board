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

// При AUTH_COOKIE_CROSS_SITE кука уходит с SameSite=None, и от CSRF её больше
// не защищает ничего, кроме Origin: его браузер подставляет сам.
@Injectable()
export class TrustedOriginGuard implements CanActivate {
  constructor(@Inject(httpConfig.KEY) private readonly http: ConfigType<typeof httpConfig>) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    const origin = request.get("origin");
    // Без Origin запрос пришёл не из браузера: CSRF так не делают.
    if (origin === undefined) return true;

    const own = `${request.protocol}://${request.get("host")}`;
    if (origin === own || this.http.allowedOrigins.includes(origin)) return true;

    throw new ForbiddenException();
  }
}

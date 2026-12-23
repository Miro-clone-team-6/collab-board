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

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// Глобальный (APP_GUARD): защита от CSRF на каждом небезопасном методе, в том
// числе на входе, где чужая страница могла бы подсунуть браузеру чужую сессию.
// При AUTH_COOKIE_CROSS_SITE кука уходит с SameSite=None, и от CSRF её больше
// не защищает ничего, кроме этой проверки: заголовки браузер подставляет сам,
// страница подделать их не может.
//
// 1. Origin есть: он должен быть адресом самого API или из ALLOWED_ORIGINS.
//    Origin: null (песочница, редирект) не доверен.
// 2. Origin нет, но есть Sec-Fetch-Site: пускаем только same-origin и none
//    (действие пользователя). same-site и cross-site отклоняются.
// 3. Нет ни того, ни другого: запрос не из браузера (curl, мобильный клиент,
//    сервер), CSRF так не делают. Браузеры на небезопасном кросс-сайтовом
//    запросе всегда присылают хотя бы один из двух заголовков.
@Injectable()
export class TrustedOriginGuard implements CanActivate {
  constructor(@Inject(httpConfig.KEY) private readonly http: ConfigType<typeof httpConfig>) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== "http") return true;

    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;

    const origin = request.get("origin");
    if (origin !== undefined) {
      const own = `${request.protocol}://${request.get("host")}`;
      if (origin === own || this.http.allowedOrigins.includes(origin)) return true;

      throw new ForbiddenException();
    }

    const site = request.get("sec-fetch-site");
    if (site === undefined || site === "same-origin" || site === "none") return true;

    throw new ForbiddenException();
  }
}

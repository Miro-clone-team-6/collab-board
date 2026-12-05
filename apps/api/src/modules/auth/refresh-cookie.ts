import type { CookieOptions } from "express";

export const REFRESH_COOKIE_NAME = "refreshToken";

export const REFRESH_COOKIE_PATH = "/api/v1/auth";

export interface RefreshCookieContext {
  isProduction: boolean;
  // Фронт на другом сайте, а не на поддомене того же.
  crossSite: boolean;
}

// Атрибуты обязаны совпадать при установке и удалении: браузер ищет куку
// по имени вместе с path, и clearCookie с другим path её не удалит.
export function refreshCookieOptions({
  isProduction,
  crossSite,
}: RefreshCookieContext): CookieOptions {
  return {
    httpOnly: true,
    // В dev фронт работает по http, а Secure-куку браузер по http не сохранит.
    // SameSite=None без Secure браузер не принимает вовсе.
    secure: isProduction || crossSite,
    // Lax не уходит на кросс-сайтовый POST, поэтому фронту на другом сайте
    // нужен None. От CSRF в этом режиме защищает TrustedOriginGuard.
    sameSite: crossSite ? "none" : "lax",
    path: REFRESH_COOKIE_PATH,
  };
}

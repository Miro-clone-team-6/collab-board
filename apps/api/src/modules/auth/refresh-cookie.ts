import type { CookieOptions } from "express";

export const REFRESH_COOKIE_NAME = "refreshToken";

export const REFRESH_COOKIE_PATH = "/api/v1/auth";

export interface RefreshCookieContext {
  isProduction: boolean;
  crossSite: boolean;
}

export function refreshCookieOptions({
  isProduction,
  crossSite,
}: RefreshCookieContext): CookieOptions {
  return {
    httpOnly: true,
    // В dev фронт по http, а Secure-куку браузер по http не сохранит; при этом
    // SameSite=None без Secure он не принимает вовсе.
    secure: isProduction || crossSite,
    // Lax не уходит на кросс-сайтовый POST: фронту на другом сайте нужен None,
    // и от CSRF там защищает TrustedOriginGuard.
    sameSite: crossSite ? "none" : "lax",
    path: REFRESH_COOKIE_PATH,
  };
}

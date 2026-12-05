import type { CookieOptions } from "express";

export const REFRESH_COOKIE_NAME = "refreshToken";

// Кука уходит только на эндпоинты auth, а не на каждый запрос к API.
export const REFRESH_COOKIE_PATH = "/api/v1/auth";

// Атрибуты обязаны совпадать при установке и удалении: браузер ищет куку
// по имени вместе с path, и clearCookie с другим path её не удалит.
export function refreshCookieOptions(isProduction: boolean): CookieOptions {
  return {
    httpOnly: true,
    // В dev фронт работает по http, а Secure-куку браузер по http не сохранит.
    secure: isProduction,
    sameSite: "lax",
    path: REFRESH_COOKIE_PATH,
  };
}

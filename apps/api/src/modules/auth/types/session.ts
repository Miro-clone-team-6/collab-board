import type { SessionResponse } from "@packages/contracts";

export interface SessionResult {
  body: SessionResponse;
  // Есть, когда выдан новый refresh-токен: контроллер уносит его в куку.
  // Нет при повторе в grace-окне — кука у клиента уже верная.
  refresh?: NewRefreshCookie;
}

export interface NewRefreshCookie {
  token: string;
  ttlMs: number;
}

export interface ClientInfo {
  userAgent?: string | undefined;
  ip?: string | undefined;
}

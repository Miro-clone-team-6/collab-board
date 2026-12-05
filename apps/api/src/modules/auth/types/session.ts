import type { SessionResponse } from "@packages/contracts";

export interface SessionResult {
  body: SessionResponse;
  // Нет при повторе в grace-окне: кука у клиента уже верная.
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

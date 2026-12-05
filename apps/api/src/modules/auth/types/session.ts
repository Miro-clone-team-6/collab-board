import type { SessionResponse } from "@packages/contracts";

export interface SessionResult {
  body: SessionResponse;
  // Уходит в куку, а не в тело ответа.
  refreshToken: string;
  refreshTtlMs: number;
}

export interface ClientInfo {
  userAgent?: string | undefined;
  ip?: string | undefined;
}

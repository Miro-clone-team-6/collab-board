import { SessionResponseSchema } from "@packages/contracts";

import {
  type AccessSession,
  clearAccessToken,
  getAccessSession,
  setLoggingOut,
  setRefreshedAccessToken,
} from "./access-token";
import { ApiError, apiErrorFromNetwork, apiErrorFromStatus } from "./api-error";

const REFRESH_TIMEOUT_MS = 10_000;
let pendingRefresh: { generation: number; result: Promise<boolean> } | undefined;
let pendingLogout: Promise<void> | undefined;

// HTTP и Socket.IO делят один запрос refresh на всю вкладку.
export async function refreshSession(attempt = getAccessSession()): Promise<boolean> {
  const current = getAccessSession();
  if (!isCurrent(current, attempt.generation)) return false;
  // Запоздалый ответ об ошибке мог прийти уже после успешного refresh.
  if (current.accessToken !== attempt.accessToken) return current.accessToken !== null;

  if (pendingRefresh) {
    if (pendingRefresh.generation === attempt.generation) return pendingRefresh.result;
    await pendingRefresh.result.catch(() => false);
    return refreshSession(attempt);
  }

  const result = exchange(attempt.generation).finally(() => {
    pendingRefresh = undefined;
  });
  pendingRefresh = { generation: attempt.generation, result };
  return result;
}

function isCurrent(session: AccessSession, generation: number): boolean {
  return session.generation === generation && !session.loggingOut;
}

async function exchange(generation: number): Promise<boolean> {
  try {
    const startedAt = Date.now();
    const response = await fetch("/api/v1/auth/refresh", {
      method: "POST",
      credentials: "include",
      signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
    });

    if (!isCurrent(getAccessSession(), generation)) return false;
    if (response.status === 401 || response.status === 403) {
      clearAccessToken();
      return false;
    }
    if (!response.ok) throw apiErrorFromStatus(response.status, undefined);

    const body: unknown = await response.json().catch((error: unknown) => {
      if (error instanceof SyntaxError) return undefined;
      throw error;
    });
    if (!isCurrent(getAccessSession(), generation)) return false;
    const session = SessionResponseSchema.safeParse(body);
    if (!session.success) throw apiErrorFromStatus(response.status, undefined);

    // JWT считает срок от целой секунды выпуска. Начало запроса даёт раннюю границу.
    const expiresAt = Math.floor(startedAt / 1_000) * 1_000 + session.data.expiresIn * 1_000;
    setRefreshedAccessToken(session.data.accessToken, expiresAt);
    return true;
  } catch (error) {
    if (!isCurrent(getAccessSession(), generation)) return false;
    if (error instanceof ApiError) throw error;
    throw apiErrorFromNetwork();
  }
}

export function endSession(logout: () => Promise<void>): Promise<void> {
  if (pendingLogout) return pendingLogout;

  const { generation } = getAccessSession();
  setLoggingOut(true);
  pendingLogout = (async () => {
    // Logout очищает cookie после того, как браузер обработал ответ ротации.
    await pendingRefresh?.result.catch(() => false);
    if (getAccessSession().generation !== generation) return;
    await logout();
    if (getAccessSession().generation === generation) clearAccessToken();
  })().finally(() => {
    if (getAccessSession().generation === generation) setLoggingOut(false);
    pendingLogout = undefined;
  });
  return pendingLogout;
}

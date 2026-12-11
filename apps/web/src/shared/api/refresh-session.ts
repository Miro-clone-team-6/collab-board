import { SessionResponseSchema } from "@packages/contracts";

import { clearAccessToken, setAccessToken } from "./access-token";

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type RefreshSlot = {
  pending: Promise<boolean> | null;
};

const slot: RefreshSlot = { pending: null };

/**
 * Один общий refresh на все параллельные 401 и на восстановление после перезагрузки.
 * Повторный вызов, пока первый ещё идёт, ждёт тот же запрос: refresh-токен одноразовый.
 */
export function refreshSession(): Promise<boolean> {
  return refreshAccessToken(slot);
}

export function refreshAccessToken(
  shared: RefreshSlot,
  fetchImpl: FetchLike = fetch,
): Promise<boolean> {
  if (shared.pending) return shared.pending;

  const pending = exchange(fetchImpl).finally(() => {
    if (shared.pending === pending) shared.pending = null;
  });
  shared.pending = pending;
  return pending;
}

async function exchange(fetchImpl: FetchLike): Promise<boolean> {
  try {
    const response = await fetchImpl("/api/v1/auth/refresh", {
      method: "POST",
      credentials: "include",
    });

    if (!response.ok) {
      clearAccessToken();
      return false;
    }

    const session = SessionResponseSchema.parse(await response.json());
    setAccessToken(session.accessToken);
    return true;
  } catch {
    clearAccessToken();
    return false;
  }
}

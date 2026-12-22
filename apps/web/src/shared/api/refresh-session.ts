import { SessionResponseSchema } from "@packages/contracts";

import { clearAccessToken, setAccessToken } from "./access-token";
import { apiErrorFromNetwork } from "./api-error";

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

type RefreshOutcome = "ok" | "denied" | "offline";

export type RefreshSlot = {
  pending: Promise<RefreshOutcome> | null;
};

const slot: RefreshSlot = { pending: null };

/**
 * Один общий refresh на все параллельные 401 и на восстановление после перезагрузки.
 * Повторный вызов, пока первый ещё идёт, ждёт тот же запрос: refresh-токен одноразовый.
 * HTTP-отказ чистит токен и возвращает false. Сеть бросает ошибку и токен не трогает.
 */
export async function refreshSession(): Promise<boolean> {
  const outcome = await refreshOutcome(slot);
  if (outcome === "offline") throw apiErrorFromNetwork();
  return outcome === "ok";
}

export function refreshAccessToken(
  shared: RefreshSlot,
  fetchImpl: FetchLike = fetch,
): Promise<boolean> {
  return refreshOutcome(shared, fetchImpl).then((outcome) => outcome === "ok");
}

function refreshOutcome(
  shared: RefreshSlot,
  fetchImpl: FetchLike = fetch,
): Promise<RefreshOutcome> {
  if (shared.pending) return shared.pending;

  const pending = exchange(fetchImpl).finally(() => {
    if (shared.pending === pending) shared.pending = null;
  });
  shared.pending = pending;
  return pending;
}

async function exchange(fetchImpl: FetchLike): Promise<RefreshOutcome> {
  try {
    const response = await fetchImpl("/api/v1/auth/refresh", {
      method: "POST",
      credentials: "include",
    });

    if (!response.ok) {
      clearAccessToken();
      return "denied";
    }

    const session = SessionResponseSchema.parse(await response.json());
    setAccessToken(session.accessToken);
    return "ok";
  } catch {
    return "offline";
  }
}

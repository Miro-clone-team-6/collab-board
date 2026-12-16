import { refreshSession } from "@/shared/api/refresh-session";

/** Тот же single-flight, что обновляет сессию после 401. */
export function refresh(): Promise<boolean> {
  return refreshSession();
}

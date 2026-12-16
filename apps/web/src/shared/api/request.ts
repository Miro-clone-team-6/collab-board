import { getAccessToken } from "./access-token";
import { ApiError, apiErrorFromNetwork, apiErrorFromStatus } from "./api-error";
import { refreshSession } from "./refresh-session";

const NO_REFRESH = [
  "/api/v1/auth/login",
  "/api/v1/auth/register",
  "/api/v1/auth/refresh",
  "/api/v1/auth/logout",
];

export type ResponseSchema<T> = {
  safeParse(data: unknown): { success: true; data: T } | { success: false };
};

export type RequestOptions<T> = {
  method?: string;
  body?: unknown;
  headers?: HeadersInit;
  signal?: AbortSignal;
  schema: ResponseSchema<T>;
};

/**
 * Проверяет успешный JSON схемой, подставляет access-токен
 * и на 401 один раз обновляет сессию через общий refresh.
 */
export async function request<T>(path: string, options: RequestOptions<T>): Promise<T> {
  try {
    let response = await fetch(path, withAuth(options));

    if (response.status === 401 && !skipsRefresh(path)) {
      const refreshed = await refreshSession();
      if (refreshed) response = await fetch(path, withAuth(options));
    }

    const body = await readBody(response);
    if (!response.ok) throw apiErrorFromStatus(response.status, body);

    const parsed = options.schema.safeParse(body);
    if (!parsed.success) throw new ApiError(response.status, "", [], "");

    return parsed.data;
  } catch (error) {
    if (error instanceof ApiError || isAbortError(error)) throw error;
    throw apiErrorFromNetwork();
  }
}

function skipsRefresh(path: string): boolean {
  return NO_REFRESH.some((endpoint) => path === endpoint || path.startsWith(`${endpoint}?`));
}

function withAuth(options: RequestOptions<unknown>): RequestInit {
  const headers = new Headers(options.headers);
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const init: RequestInit = {
    method: options.method ?? "GET",
    headers,
    credentials: "include",
  };

  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
    init.body = JSON.stringify(options.body);
  }
  if (options.signal) init.signal = options.signal;

  return init;
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;

  const text = await response.text();
  if (text.trim() === "") return undefined;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

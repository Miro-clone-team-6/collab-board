import { getAccessSession } from "./access-token";
import { ApiError, apiErrorFromNetwork, apiErrorFromStatus } from "./api-error";
import { httpErrorText } from "./api-error-text";
import { refreshSession } from "./refresh-session";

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
 * Публичный запрос: cookie уходят, access-токен не подставляется,
 * 401 не запускает refresh.
 */
export async function publicRequest<T>(path: string, options: RequestOptions<T>): Promise<T> {
  return send(path, options, toInit(options, null));
}

/**
 * Защищённый запрос: подставляет access-токен и на 401 один раз
 * обновляет сессию через общий refresh, затем повторяет запрос.
 */
export async function authRequest<T>(path: string, options: RequestOptions<T>): Promise<T> {
  try {
    const attempt = getAccessSession();
    let response = await fetch(path, toInit(options, attempt.accessToken));

    if (response.status === 401) {
      const refreshed = await refreshSession(attempt);
      const current = getAccessSession();
      if (refreshed && current.generation === attempt.generation && !current.loggingOut) {
        response = await fetch(path, toInit(options, current.accessToken));
      }
    }

    return await readSuccess(response, options.schema);
  } catch (error) {
    if (error instanceof ApiError || isAbortError(error)) throw error;
    throw apiErrorFromNetwork();
  }
}

async function send<T>(path: string, options: RequestOptions<T>, init: RequestInit): Promise<T> {
  try {
    const response = await fetch(path, init);
    return await readSuccess(response, options.schema);
  } catch (error) {
    if (error instanceof ApiError || isAbortError(error)) throw error;
    throw apiErrorFromNetwork();
  }
}

async function readSuccess<T>(response: Response, schema: ResponseSchema<T>): Promise<T> {
  const body = await readBody(response);
  if (!response.ok) throw apiErrorFromStatus(response.status, body);

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(response.status, null, [], httpErrorText(response.status, null, false));
  }

  return parsed.data;
}

function toInit(options: RequestOptions<unknown>, token: string | null): RequestInit {
  const headers = new Headers(options.headers);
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

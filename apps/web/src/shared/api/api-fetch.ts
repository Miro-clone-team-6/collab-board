import { getAccessToken } from "./access-token";
import { refreshSession } from "./refresh-session";

const NO_REFRESH = [
  "/api/v1/auth/login",
  "/api/v1/auth/register",
  "/api/v1/auth/refresh",
  "/api/v1/auth/logout",
];

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(input, withAuth(init));

  if (response.status !== 401 || skipsRefresh(input)) return response;

  const refreshed = await refreshSession();
  if (!refreshed) return response;

  return fetch(input, withAuth(init));
}

function skipsRefresh(input: string): boolean {
  return NO_REFRESH.some((path) => input === path || input.startsWith(`${path}?`));
}

function withAuth(init: RequestInit): RequestInit {
  const headers = new Headers(init.headers);
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  return { ...init, headers, credentials: init.credentials ?? "include" };
}

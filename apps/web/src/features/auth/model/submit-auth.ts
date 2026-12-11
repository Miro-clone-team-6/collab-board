import {
  type LoginRequest,
  type RegisterRequest,
  SessionResponseSchema,
  UserResponseSchema,
} from "@packages/contracts";

import { clearAccessToken, setAccessToken } from "@/shared/api/access-token";
import { type AuthFailure, authFailureFromStatus } from "@/shared/api/auth-error";

export type AuthSubmitResult = { ok: true } | { ok: false; error: AuthFailure };

export async function submitLogin(body: LoginRequest): Promise<AuthSubmitResult> {
  return postSession("/api/v1/auth/login", body, "login");
}

export async function submitRegister(body: RegisterRequest): Promise<AuthSubmitResult> {
  let response: Response;
  try {
    response = await fetch("/api/v1/auth/register", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: unreachable() };
  }

  if (!response.ok) {
    return {
      ok: false,
      error: authFailureFromStatus(response.status, await readJson(response), "register"),
    };
  }

  const parsed = UserResponseSchema.safeParse(await readJson(response));
  if (!parsed.success) {
    return { ok: false, error: { form: "Что-то пошло не так. Попробуйте снова.", fields: {} } };
  }

  const signedIn = await submitLogin({ email: body.email, password: body.password });
  if (!signedIn.ok) {
    return {
      ok: false,
      error: {
        form: "Аккаунт создан, но войти не удалось. Попробуйте войти.",
        fields: {},
      },
    };
  }

  return signedIn;
}

async function postSession(
  path: string,
  body: LoginRequest,
  mode: "login" | "register",
): Promise<AuthSubmitResult> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: unreachable() };
  }

  const payload = await readJson(response);
  if (!response.ok) {
    clearAccessToken();
    return { ok: false, error: authFailureFromStatus(response.status, payload, mode) };
  }

  const session = SessionResponseSchema.safeParse(payload);
  if (!session.success) {
    clearAccessToken();
    return { ok: false, error: { form: "Что-то пошло не так. Попробуйте снова.", fields: {} } };
  }

  setAccessToken(session.data.accessToken);
  return { ok: true };
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function unreachable(): AuthFailure {
  return { form: "Не удалось связаться с сервером. Попробуйте снова.", fields: {} };
}

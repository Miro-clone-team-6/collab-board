import { type RegisterRequest, UserResponseSchema } from "@packages/contracts";

import { request } from "@/shared/api/request";

import { login } from "./login";

const SIGNED_IN_FAILED = "Аккаунт создан, но войти не удалось. Попробуйте войти.";

export async function register(body: RegisterRequest): Promise<void> {
  await request("/api/v1/auth/register", {
    method: "POST",
    body,
    schema: UserResponseSchema,
  });

  try {
    await login({ email: body.email, password: body.password });
  } catch {
    throw new Error(SIGNED_IN_FAILED);
  }
}

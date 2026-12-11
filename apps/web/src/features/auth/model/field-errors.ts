import {
  type LoginRequest,
  LoginRequestSchema,
  type RegisterRequest,
  RegisterRequestSchema,
} from "@packages/contracts";

import { type AuthFailure, type AuthField, friendlyFieldMessage } from "@/shared/api/auth-error";

export function loginFieldErrors(value: LoginRequest): AuthFailure["fields"] {
  return issues(LoginRequestSchema.safeParse(value).error?.issues, "login");
}

export function registerFieldErrors(value: RegisterRequest): AuthFailure["fields"] {
  return issues(RegisterRequestSchema.safeParse(value).error?.issues, "register");
}

function issues(
  list: { path: PropertyKey[] }[] | undefined,
  mode: "login" | "register",
): AuthFailure["fields"] {
  const fields: AuthFailure["fields"] = {};
  if (!list) return fields;

  for (const issue of list) {
    const key = issue.path[0];
    if ((key === "email" || key === "name" || key === "password") && !fields[key]) {
      fields[key] = friendlyFieldMessage(key, mode);
    }
  }
  return fields;
}

export function hasFieldErrors(fields: Partial<Record<AuthField, string>>): boolean {
  return Object.keys(fields).length > 0;
}

import {
  type LoginRequest,
  LoginRequestSchema,
  type RegisterRequest,
  RegisterRequestSchema,
} from "@packages/contracts";

import { ApiError } from "@/shared/api/api-error";

export type AuthField = "email" | "name" | "password";

export type AuthFieldErrors = Partial<Record<AuthField, string>>;

export type AuthFormError = {
  form: string | null;
  fields: AuthFieldErrors;
};

const EMPTY_FORM_ERROR: AuthFormError = { form: null, fields: {} };

export function loginFieldErrors(value: LoginRequest): AuthFieldErrors {
  return issues(LoginRequestSchema.safeParse(value).error?.issues, "login");
}

export function registerFieldErrors(value: RegisterRequest): AuthFieldErrors {
  return issues(RegisterRequestSchema.safeParse(value).error?.issues, "register");
}

export function hasFieldErrors(fields: AuthFieldErrors): boolean {
  return Object.keys(fields).length > 0;
}

export function authFormError(error: unknown, mode: "login" | "register"): AuthFormError {
  if (error instanceof ApiError) {
    const fields = issues(error.issues, mode);
    if (hasFieldErrors(fields)) return { form: null, fields };
    return error.message.length > 0 ? { form: error.message, fields: {} } : EMPTY_FORM_ERROR;
  }

  if (error instanceof Error && error.message.length > 0) {
    return { form: error.message, fields: {} };
  }

  return EMPTY_FORM_ERROR;
}

function issues(
  list: readonly { path: readonly PropertyKey[] }[] | undefined,
  mode: "login" | "register",
): AuthFieldErrors {
  const fields: AuthFieldErrors = {};
  if (!list) return fields;

  for (const issue of list) {
    const key = issue.path[0];
    if ((key === "email" || key === "name" || key === "password") && !fields[key]) {
      fields[key] = friendlyFieldMessage(key, mode);
    }
  }
  return fields;
}

function friendlyFieldMessage(field: AuthField, mode: "login" | "register"): string {
  if (field === "email") return "Укажите почту, не длиннее 254 символов.";
  if (field === "name") return "Укажите имя от 1 до 100 символов.";
  if (mode === "login") return "Введите пароль.";
  return "От 8 до 128 символов.";
}

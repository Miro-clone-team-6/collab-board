import {
  type LoginRequest,
  LoginRequestSchema,
  type RegisterRequest,
  RegisterRequestSchema,
} from "@packages/contracts";

import { ApiError } from "@/shared/api/api-error";

import {
  AUTH_FIELD_EMAIL,
  AUTH_FIELD_LOGIN_PASSWORD,
  AUTH_FIELD_NAME,
  AUTH_FIELD_REGISTER_PASSWORD,
  AUTH_FORM_FALLBACK,
} from "./messages";

export type AuthField = "email" | "name" | "password";

export type AuthFieldErrors = Partial<Record<AuthField, string>>;

export type AuthFormError = {
  form: string | null;
  fields: AuthFieldErrors;
};

export function loginFieldErrors(value: LoginRequest): AuthFieldErrors {
  const parsed = LoginRequestSchema.safeParse(value);
  if (parsed.success) return {};
  return mapFlattenedFields(parsed.error.flatten().fieldErrors, "login");
}

export function registerFieldErrors(value: RegisterRequest): AuthFieldErrors {
  const parsed = RegisterRequestSchema.safeParse(value);
  if (parsed.success) return {};
  return mapFlattenedFields(parsed.error.flatten().fieldErrors, "register");
}

export function hasFieldErrors(fields: AuthFieldErrors): boolean {
  return Object.keys(fields).length > 0;
}

export function withoutAuthFieldError(fields: AuthFieldErrors, field: AuthField): AuthFieldErrors {
  if (fields[field] === undefined) return fields;
  const next = { ...fields };
  delete next[field];
  return next;
}

const emptyAuthFormError: AuthFormError = { form: null, fields: {} };

export function visibleAuthFormError({
  clientFields,
  notice,
  mutationError,
  mode,
  clearedFields = {},
}: {
  clientFields: AuthFieldErrors;
  notice: string | null;
  mutationError: unknown;
  mode: "login" | "register";
  clearedFields?: AuthFieldErrors;
}): AuthFormError {
  const fromMutation =
    mutationError == null ? emptyAuthFormError : authFormError(mutationError, mode);
  const sourceFields = hasFieldErrors(clientFields) ? clientFields : fromMutation.fields;
  const fields = withoutClearedAuthFields(sourceFields, clearedFields);
  const form = notice ?? (hasFieldErrors(clientFields) ? null : fromMutation.form);
  return { form, fields };
}

function withoutClearedAuthFields(
  fields: AuthFieldErrors,
  clearedFields: AuthFieldErrors,
): AuthFieldErrors {
  let next = fields;
  if (clearedFields.email) next = withoutAuthFieldError(next, "email");
  if (clearedFields.name) next = withoutAuthFieldError(next, "name");
  if (clearedFields.password) next = withoutAuthFieldError(next, "password");
  return next;
}

export function authFormError(error: unknown, mode: "login" | "register"): AuthFormError {
  if (error instanceof ApiError) {
    const fields = fieldsFromApiIssues(error.issues, mode);
    if (hasFieldErrors(fields)) return { form: null, fields };
    return { form: formText(error.message), fields: {} };
  }

  if (error instanceof Error) {
    return { form: formText(error.message), fields: {} };
  }

  return { form: AUTH_FORM_FALLBACK, fields: {} };
}

function mapFlattenedFields(
  fieldErrors: Partial<Record<string, string[] | undefined>>,
  mode: "login" | "register",
): AuthFieldErrors {
  const fields: AuthFieldErrors = {};
  if (fieldErrors.email?.[0]) fields.email = AUTH_FIELD_EMAIL;
  if (fieldErrors.name?.[0]) fields.name = AUTH_FIELD_NAME;
  if (fieldErrors.password?.[0]) {
    fields.password = mode === "login" ? AUTH_FIELD_LOGIN_PASSWORD : AUTH_FIELD_REGISTER_PASSWORD;
  }
  return fields;
}

function fieldsFromApiIssues(
  issues: readonly { path: readonly (string | number)[] }[],
  mode: "login" | "register",
): AuthFieldErrors {
  const fields: AuthFieldErrors = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if ((key === "email" || key === "name" || key === "password") && !fields[key]) {
      fields[key] = fieldMessage(key, mode);
    }
  }
  return fields;
}

function fieldMessage(field: AuthField, mode: "login" | "register"): string {
  if (field === "email") return AUTH_FIELD_EMAIL;
  if (field === "name") return AUTH_FIELD_NAME;
  if (mode === "login") return AUTH_FIELD_LOGIN_PASSWORD;
  return AUTH_FIELD_REGISTER_PASSWORD;
}

function formText(message: string): string {
  return message.trim().length > 0 ? message : AUTH_FORM_FALLBACK;
}

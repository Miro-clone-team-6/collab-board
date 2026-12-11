export type AuthField = "email" | "name" | "password";

export type AuthFailure = {
  form: string | null;
  fields: Partial<Record<AuthField, string>>;
};

const FIELDS: readonly AuthField[] = ["email", "name", "password"];

export function authFailureFromStatus(
  status: number,
  body: unknown,
  mode: "login" | "register" = "login",
): AuthFailure {
  if (status === 401) {
    return { form: "Неверная почта или пароль.", fields: {} };
  }
  if (status === 409) {
    return { form: "Эта почта уже зарегистрирована.", fields: {} };
  }
  if (status === 429) {
    return { form: "Слишком много попыток. Повторите через минуту.", fields: {} };
  }
  if (status === 403) {
    return {
      form: "Запрос заблокирован. Этому сайту нельзя обращаться к API.",
      fields: {},
    };
  }
  if (status === 400) {
    const fields = fieldsFromBody(body, mode);
    if (Object.keys(fields).length > 0) return { form: null, fields };
    return { form: "Проверьте форму и попробуйте снова.", fields: {} };
  }

  return { form: "Что-то пошло не так. Попробуйте снова.", fields: {} };
}

export function friendlyFieldMessage(field: AuthField, mode: "login" | "register"): string {
  if (field === "email") return "Укажите почту, не длиннее 254 символов.";
  if (field === "name") return "Укажите имя от 1 до 100 символов.";
  if (mode === "login") return "Введите пароль.";
  return "От 8 до 128 символов.";
}

function fieldsFromBody(
  body: unknown,
  mode: "login" | "register",
): Partial<Record<AuthField, string>> {
  if (!isRecord(body) || !Array.isArray(body.errors)) return {};

  const fields: Partial<Record<AuthField, string>> = {};
  for (const error of body.errors) {
    if (!isRecord(error) || !Array.isArray(error.path)) continue;
    const key = error.path[0];
    if (!isAuthField(key) || fields[key]) continue;
    fields[key] = friendlyFieldMessage(key, mode);
  }
  return fields;
}

function isAuthField(value: unknown): value is AuthField {
  return typeof value === "string" && FIELDS.some((field) => field === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

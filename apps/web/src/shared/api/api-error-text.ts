import {
  EMAIL_ALREADY_TAKEN,
  type ErrorCode,
  INVALID_CREDENTIALS,
  INVALID_REFRESH_SESSION,
} from "@packages/contracts";

const CODE_TEXT: Record<ErrorCode, string> = {
  [INVALID_CREDENTIALS]: "Неверная почта или пароль.",
  [EMAIL_ALREADY_TAKEN]: "Эта почта уже зарегистрирована.",
  [INVALID_REFRESH_SESSION]: "Сессия истекла. Войдите снова.",
};

const RATE_LIMIT_TEXT = "Слишком много попыток. Повторите через минуту.";
const FORBIDDEN_TEXT = "Запрос заблокирован. Этому сайту нельзя обращаться к API.";
const DEFAULT_ERROR_TEXT = "Не удалось выполнить запрос. Попробуйте снова.";

export const NETWORK_TEXT = "Не удалось связаться с сервером. Попробуйте снова.";

export function httpErrorText(
  status: number,
  code: ErrorCode | null,
  hasFieldIssues: boolean,
): string {
  if (code !== null) return CODE_TEXT[code];
  if (status === 429) return RATE_LIMIT_TEXT;
  if (status === 403) return FORBIDDEN_TEXT;
  if (hasFieldIssues) return "";
  return DEFAULT_ERROR_TEXT;
}

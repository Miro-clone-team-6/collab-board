import {
  BOARD_BUSY,
  BOARD_FORBIDDEN,
  BOARD_NOT_FOUND,
  EMAIL_ALREADY_TAKEN,
  type ErrorCode,
  INVALID_CREDENTIALS,
  INVALID_REFRESH_SESSION,
  INVITE_NOT_FOUND,
  MEMBER_CONFLICT,
  MEMBER_NOT_FOUND,
} from "@packages/contracts";

const CODE_TEXT: Record<ErrorCode, string> = {
  [INVALID_CREDENTIALS]: "Неверная почта или пароль.",
  [EMAIL_ALREADY_TAKEN]: "Эта почта уже зарегистрирована.",
  [INVALID_REFRESH_SESSION]: "Сессия истекла. Войдите снова.",
  [BOARD_NOT_FOUND]: "Доска не найдена.",
  [BOARD_FORBIDDEN]: "Недостаточно прав для выполнения действия.",
  [BOARD_BUSY]: "Не удалось выполнить операцию. Попробуйте позже.",
  [INVITE_NOT_FOUND]: "Приглашение недействительно.",
  [MEMBER_NOT_FOUND]: "Участник не найден.",
  [MEMBER_CONFLICT]: "Роль участника уже изменили. Обновите список участников.",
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

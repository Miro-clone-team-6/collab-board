import { type ErrorCode, ErrorCodeSchema } from "@packages/contracts";

export type ApiIssue = {
  path: readonly (string | number)[];
};

const CODE_TEXT: Record<ErrorCode, string> = {
  INVALID_CREDENTIALS: "Неверная почта или пароль.",
  EMAIL_ALREADY_TAKEN: "Эта почта уже зарегистрирована.",
  INVALID_REFRESH_SESSION: "Сессия истекла. Войдите снова.",
};

const RATE_LIMIT_TEXT = "Слишком много попыток. Повторите через минуту.";
const FORBIDDEN_TEXT = "Запрос заблокирован. Этому сайту нельзя обращаться к API.";
const NETWORK_TEXT = "Не удалось связаться с сервером. Попробуйте снова.";

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | "";
  readonly issues: readonly ApiIssue[];

  constructor(status: number, code: ErrorCode | "", issues: readonly ApiIssue[], message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

export function apiErrorFromStatus(status: number, body: unknown): ApiError {
  const issues = status === 400 ? issuesFromBody(body) : [];
  const code = status === 429 || status === 403 || issues.length > 0 ? "" : codeFromBody(body);

  return new ApiError(status, code, issues, textFor(status, code));
}

export function apiErrorFromNetwork(): ApiError {
  return new ApiError(0, "", [], NETWORK_TEXT);
}

function textFor(status: number, code: ErrorCode | ""): string {
  if (code !== "") return CODE_TEXT[code];
  if (status === 429) return RATE_LIMIT_TEXT;
  if (status === 403) return FORBIDDEN_TEXT;
  return "";
}

function codeFromBody(body: unknown): ErrorCode | "" {
  if (!isRecord(body)) return "";
  const parsed = ErrorCodeSchema.safeParse(body.error);
  return parsed.success ? parsed.data : "";
}

function issuesFromBody(body: unknown): ApiIssue[] {
  if (!isRecord(body) || !Array.isArray(body.errors)) return [];

  const issues: ApiIssue[] = [];
  for (const error of body.errors) {
    const path = issuePath(error);
    if (path) issues.push({ path });
  }
  return issues;
}

function issuePath(error: unknown): readonly (string | number)[] | null {
  if (!isRecord(error) || !Array.isArray(error.path) || error.path.length === 0) return null;

  const path: (string | number)[] = [];
  for (const segment of error.path) {
    if (typeof segment !== "string" && typeof segment !== "number") return null;
    path.push(segment);
  }
  return path;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

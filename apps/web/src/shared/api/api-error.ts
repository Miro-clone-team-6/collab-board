import {
  type ErrorCode,
  ErrorCodeSchema,
  type HttpErrorBody,
  HttpErrorBodySchema,
} from "@packages/contracts";

import { httpErrorText, NETWORK_TEXT } from "./api-error-text";

export type ApiIssue = {
  path: readonly (string | number)[];
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | null;
  readonly issues: readonly ApiIssue[];

  constructor(
    status: number,
    code: ErrorCode | null,
    issues: readonly ApiIssue[],
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

export function apiErrorFromStatus(status: number, body: unknown): ApiError {
  const parsed = HttpErrorBodySchema.safeParse(body);
  const issues = status === 400 && parsed.success ? issuesFromBody(parsed.data.errors) : [];
  const code =
    status === 429 || status === 403 || issues.length > 0
      ? null
      : codeFromBody(parsed.success ? parsed.data.error : undefined);

  return new ApiError(status, code, issues, httpErrorText(status, code, issues.length > 0));
}

export function apiErrorFromNetwork(): ApiError {
  return new ApiError(0, null, [], NETWORK_TEXT);
}

function codeFromBody(error: string | undefined): ErrorCode | null {
  const parsed = ErrorCodeSchema.safeParse(error);
  return parsed.success ? parsed.data : null;
}

function issuesFromBody(errors: HttpErrorBody["errors"]): ApiIssue[] {
  if (!errors) return [];

  const issues: ApiIssue[] = [];
  for (const error of errors) {
    if (error.path.length === 0) continue;
    issues.push({ path: error.path });
  }
  return issues;
}

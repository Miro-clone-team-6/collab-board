import { HttpStatus } from "@nestjs/common";
import {
  EMAIL_ALREADY_TAKEN,
  type ErrorCode,
  INVALID_CREDENTIALS,
  INVALID_REFRESH_SESSION,
} from "@packages/contracts";

// Register public application error codes here when adding business modules.
export const applicationErrorStatuses = new Map<ErrorCode, HttpStatus>([
  // ApplicationError с code = EMAIL_ALREADY_TAKEN → HTTP 409
  [EMAIL_ALREADY_TAKEN, HttpStatus.CONFLICT],
  [INVALID_CREDENTIALS, HttpStatus.UNAUTHORIZED],
  [INVALID_REFRESH_SESSION, HttpStatus.UNAUTHORIZED],
]);

import { HttpStatus } from "@nestjs/common";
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

export const applicationErrorStatuses = new Map<ErrorCode, HttpStatus>([
  [EMAIL_ALREADY_TAKEN, HttpStatus.CONFLICT],
  [INVALID_CREDENTIALS, HttpStatus.UNAUTHORIZED],
  [INVALID_REFRESH_SESSION, HttpStatus.UNAUTHORIZED],
  [BOARD_NOT_FOUND, HttpStatus.NOT_FOUND],
  [BOARD_FORBIDDEN, HttpStatus.FORBIDDEN],
  [BOARD_BUSY, HttpStatus.SERVICE_UNAVAILABLE],
  [INVITE_NOT_FOUND, HttpStatus.NOT_FOUND],
  [MEMBER_NOT_FOUND, HttpStatus.NOT_FOUND],
  [MEMBER_CONFLICT, HttpStatus.CONFLICT],
]);

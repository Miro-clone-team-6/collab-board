import { HttpStatus } from "@nestjs/common";

// Register public application error codes here when adding business modules.
export const applicationErrorStatuses = new Map<string, HttpStatus>([
  // ApplicationError с code = "EMAIL_ALREADY_TAKEN" → HTTP 409
  ["EMAIL_ALREADY_TAKEN", HttpStatus.CONFLICT],
  ["INVALID_CREDENTIALS", HttpStatus.UNAUTHORIZED],
  ["INVALID_REFRESH_SESSION", HttpStatus.UNAUTHORIZED],
  ["BOARD_NOT_FOUND", HttpStatus.NOT_FOUND],
  ["BOARD_FORBIDDEN", HttpStatus.FORBIDDEN],
  ["BOARD_BUSY", HttpStatus.SERVICE_UNAVAILABLE],
]);

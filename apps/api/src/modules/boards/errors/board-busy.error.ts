import { ApplicationError } from "../../../errors/application.error.js";

export class BoardBusyError extends ApplicationError {
  readonly code = "BOARD_BUSY";

  constructor(options?: ErrorOptions) {
    super("Board operation timed out", options);
  }
}

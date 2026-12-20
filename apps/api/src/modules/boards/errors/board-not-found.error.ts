import { ApplicationError } from "../../../errors/application.error.js";

export class BoardNotFoundError extends ApplicationError {
  readonly code = "BOARD_NOT_FOUND";

  constructor(options?: ErrorOptions) {
    super("Board not found", options);
  }
}

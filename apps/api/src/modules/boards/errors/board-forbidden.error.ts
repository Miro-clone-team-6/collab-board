import { ApplicationError } from "../../../errors/application.error.js";

export class BoardForbiddenError extends ApplicationError {
  readonly code = "BOARD_FORBIDDEN";

  constructor(options?: ErrorOptions) {
    super("This action is not allowed on the board", options);
  }
}

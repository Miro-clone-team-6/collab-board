import { INVALID_REFRESH_SESSION } from "@packages/contracts";
import { ApplicationError } from "../../../errors/application.error.js";

export class InvalidRefreshSessionError extends ApplicationError {
  readonly code = INVALID_REFRESH_SESSION;

  constructor(options?: ErrorOptions) {
    super("Refresh session is not valid", options);
  }
}

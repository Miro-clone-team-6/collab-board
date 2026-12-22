import { INVALID_CREDENTIALS } from "@packages/contracts";
import { ApplicationError } from "../../../errors/application.error.js";

export class InvalidCredentialsError extends ApplicationError {
  readonly code = INVALID_CREDENTIALS;

  constructor(options?: ErrorOptions) {
    super("Invalid email or password", options);
  }
}

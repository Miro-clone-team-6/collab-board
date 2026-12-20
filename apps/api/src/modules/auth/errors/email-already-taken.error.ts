import { EMAIL_ALREADY_TAKEN } from "@packages/contracts";
import { ApplicationError } from "../../../errors/application.error.js";

export class EmailAlreadyTakenError extends ApplicationError {
  readonly code = EMAIL_ALREADY_TAKEN;

  constructor(options?: ErrorOptions) {
    super("Email is already taken", options);
  }
}

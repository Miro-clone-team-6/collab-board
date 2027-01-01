import { ApplicationError } from "../../../errors/application.error.js";

export class InviteNotFoundError extends ApplicationError {
  readonly code = "INVITE_NOT_FOUND";

  constructor(options?: ErrorOptions) {
    super("Invite not found", options);
  }
}

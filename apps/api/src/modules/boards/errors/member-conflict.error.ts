import { ApplicationError } from "../../../errors/application.error.js";

export class MemberConflictError extends ApplicationError {
  readonly code = "MEMBER_CONFLICT";

  constructor(options?: ErrorOptions) {
    super("Member has changed", options);
  }
}

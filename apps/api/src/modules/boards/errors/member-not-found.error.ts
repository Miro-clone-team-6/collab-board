import { ApplicationError } from "../../../errors/application.error.js";

export class MemberNotFoundError extends ApplicationError {
  readonly code = "MEMBER_NOT_FOUND";

  constructor(options?: ErrorOptions) {
    super("Member not found", options);
  }
}

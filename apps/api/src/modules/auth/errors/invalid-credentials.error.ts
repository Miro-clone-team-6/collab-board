import { ApplicationError } from "../../../errors/application.error.js";

export class InvalidCredentialsError extends ApplicationError {
  readonly code = "INVALID_CREDENTIALS";

  // Сообщение не уточняет, что именно не подошло: иначе по ответу перебирают
  // зарегистрированные адреса.
  constructor(options?: ErrorOptions) {
    super("Invalid email or password", options);
  }
}

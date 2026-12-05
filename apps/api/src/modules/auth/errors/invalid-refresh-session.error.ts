import { ApplicationError } from "../../../errors/application.error.js";

export class InvalidRefreshSessionError extends ApplicationError {
  readonly code = "INVALID_REFRESH_SESSION";

  // Один ответ на все случаи: куки нет, токен неизвестен, отозван или истёк.
  // Клиенту в любом из них нужно одно и то же — войти заново.
  constructor(options?: ErrorOptions) {
    super("Refresh session is not valid", options);
  }
}

import { z } from "zod";

export const EMAIL_ALREADY_TAKEN = "EMAIL_ALREADY_TAKEN";
export const INVALID_CREDENTIALS = "INVALID_CREDENTIALS";
export const INVALID_REFRESH_SESSION = "INVALID_REFRESH_SESSION";

export const ErrorCodeSchema = z.enum([
  EMAIL_ALREADY_TAKEN,
  INVALID_CREDENTIALS,
  INVALID_REFRESH_SESSION,
]);

export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

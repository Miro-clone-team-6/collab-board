import { z } from "zod";

export const ErrorCodeSchema = z.enum([
  "EMAIL_ALREADY_TAKEN",
  "INVALID_CREDENTIALS",
  "INVALID_REFRESH_SESSION",
]);

export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

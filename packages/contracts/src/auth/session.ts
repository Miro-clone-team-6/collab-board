import { z } from "zod";

// Общий ответ POST /auth/login и POST /auth/refresh. refresh-токен в тело
// не попадает — он уходит HttpOnly-кукой.
export const SessionResponseSchema = z.object({
  accessToken: z.string(),
  expiresIn: z.number().int().positive(),
});

export type SessionResponse = z.infer<typeof SessionResponseSchema>;

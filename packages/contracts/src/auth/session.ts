import { z } from "zod";

export const SessionResponseSchema = z.object({
  accessToken: z.string(),
  expiresIn: z.number().int().positive(),
});

export type SessionResponse = z.infer<typeof SessionResponseSchema>;

import { z } from "zod";

export const UserResponseSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  name: z.string(),
  avatarUrl: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export type UserResponse = z.infer<typeof UserResponseSchema>;

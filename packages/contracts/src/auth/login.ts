import { z } from "zod";

export const LoginRequestSchema = z.object({
  email: z.email().max(254).toLowerCase(),
  // Только непустота: парольная политика относится к регистрации. Её повтор
  // здесь закрыл бы вход аккаунтам по старым правилам и выдал бы требования
  // к паролю в ответе 400.
  password: z.string().min(1).max(128),
});

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

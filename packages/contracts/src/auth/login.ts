import { z } from "zod";

export const LoginRequestSchema = z.object({
  email: z.email().max(254).toLowerCase(),
  // Только непустота: политика пароля относится к регистрации, её повтор
  // закрыл бы вход аккаунтам по старым правилам.
  password: z.string().min(1).max(128),
});

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

import type { UserResponse } from "@packages/contracts";
import type { User } from "../../../generated/prisma/client.js";

// Поля перечисляются руками, а не через spread: в модели есть passwordHash.
export function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt.toISOString(),
  };
}

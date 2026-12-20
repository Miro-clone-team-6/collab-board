import { type RegisterRequest, UserResponseSchema } from "@packages/contracts";

import { publicRequest } from "@/shared/api/request";

export async function register(body: RegisterRequest): Promise<void> {
  await publicRequest("/api/v1/auth/register", {
    method: "POST",
    body,
    schema: UserResponseSchema,
  });
}

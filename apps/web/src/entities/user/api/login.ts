import { type LoginRequest, SessionResponseSchema } from "@packages/contracts";

import { setAccessToken } from "@/shared/api/access-token";
import { request } from "@/shared/api/request";

export async function login(body: LoginRequest): Promise<void> {
  const session = await request("/api/v1/auth/login", {
    method: "POST",
    body,
    schema: SessionResponseSchema,
  });
  setAccessToken(session.accessToken);
}

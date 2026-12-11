import { UserResponseSchema } from "@packages/contracts";

import { apiFetch } from "@/shared/api/api-fetch";

import type { User } from "../model/types";

export async function fetchCurrentUser(): Promise<User | null> {
  try {
    const response = await apiFetch("/api/v1/auth/me");
    if (!response.ok) return null;

    const body: unknown = await response.json();
    const user = UserResponseSchema.safeParse(body);
    if (!user.success) return null;

    return { id: user.data.id, name: user.data.name, email: user.data.email };
  } catch {
    return null;
  }
}

import { type UserResponse, UserResponseSchema } from "@packages/contracts";
import { queryOptions } from "@tanstack/react-query";

import { getAccessToken } from "@/shared/api/access-token";
import { ApiError } from "@/shared/api/api-error";
import { refreshSession } from "@/shared/api/refresh-session";
import { authRequest } from "@/shared/api/request";

export function me(signal?: AbortSignal): Promise<UserResponse> {
  return authRequest("/api/v1/auth/me", {
    schema: UserResponseSchema,
    ...(signal ? { signal } : {}),
  });
}

export const meQueryOptions = queryOptions({
  queryKey: ["me"],
  retry: false,
  staleTime: Infinity,
  queryFn: async ({ signal }) => {
    if (getAccessToken() === null) {
      const refreshed = await refreshSession();
      if (!refreshed) return null;
    }

    try {
      return await me(signal);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && getAccessToken() === null) {
        return null;
      }
      throw error;
    }
  },
});

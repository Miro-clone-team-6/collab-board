import { type UserResponse, UserResponseSchema } from "@packages/contracts";
import { queryOptions } from "@tanstack/react-query";

import { getAccessToken } from "@/shared/api/access-token";
import { ApiError } from "@/shared/api/api-error";
import { request } from "@/shared/api/request";

import { refresh } from "./refresh";

export function me(signal?: AbortSignal): Promise<UserResponse> {
  return request("/api/v1/auth/me", {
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
      const refreshed = await refresh();
      if (!refreshed) return null;
    }

    try {
      return await me(signal);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
});

"use client";

import type { LoginRequest } from "@packages/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { login, meQueryOptions } from "@/entities/user";
import { clearAccessToken } from "@/shared/api/access-token";

const PROFILE_MISSING = "Вход выполнен, но профиль не загрузился.";

export function useLogin() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: LoginRequest) => {
      await login(body);
      const profile = await fetchMe(queryClient);
      if (profile === null) {
        clearAccessToken();
        throw new Error(PROFILE_MISSING);
      }
      return profile;
    },
  });
}

async function fetchMe(queryClient: ReturnType<typeof useQueryClient>) {
  const { queryKey } = meQueryOptions;
  // Гостевой кэш со staleTime: Infinity иначе вернётся без нового запроса.
  await queryClient.cancelQueries({ queryKey });
  await queryClient.invalidateQueries({ queryKey, refetchType: "none" });
  return queryClient.fetchQuery(meQueryOptions);
}

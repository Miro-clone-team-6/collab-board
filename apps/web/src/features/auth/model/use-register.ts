"use client";

import type { RegisterRequest } from "@packages/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { meQueryOptions, register } from "@/entities/user";
import { clearAccessToken } from "@/shared/api/access-token";

const PROFILE_MISSING = "Аккаунт создан, но профиль не загрузился.";

export function useRegister() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: RegisterRequest) => {
      await register(body);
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

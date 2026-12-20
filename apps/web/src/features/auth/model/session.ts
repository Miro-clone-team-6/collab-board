import type { LoginRequest, RegisterRequest, UserResponse } from "@packages/contracts";
import type { QueryClient } from "@tanstack/react-query";

import { login, meQueryOptions, register } from "@/entities/user";
import { clearAccessToken } from "@/shared/api/access-token";

import {
  LOGIN_PROFILE_MISSING,
  REGISTER_PROFILE_MISSING,
  REGISTER_SIGNED_IN_FAILED,
} from "./messages";

export async function signIn(queryClient: QueryClient, body: LoginRequest): Promise<UserResponse> {
  await login(body);
  return requireProfile(queryClient, LOGIN_PROFILE_MISSING);
}

export async function registerAndSignIn(
  queryClient: QueryClient,
  body: RegisterRequest,
): Promise<UserResponse> {
  await register(body);
  try {
    await login({ email: body.email, password: body.password });
  } catch {
    throw new Error(REGISTER_SIGNED_IN_FAILED);
  }
  return requireProfile(queryClient, REGISTER_PROFILE_MISSING);
}

async function requireProfile(
  queryClient: QueryClient,
  missingMessage: string,
): Promise<UserResponse> {
  const profile = await fetchMe(queryClient);
  if (profile === null) {
    // Иначе me может считать сессию живой: токен ещё есть, а профиля нет.
    clearAccessToken();
    throw new Error(missingMessage);
  }
  return profile;
}

async function fetchMe(queryClient: QueryClient): Promise<UserResponse | null> {
  const { queryKey } = meQueryOptions;
  // Гостевой кэш со staleTime: Infinity иначе вернётся без нового запроса.
  await queryClient.cancelQueries({ queryKey });
  await queryClient.invalidateQueries({ queryKey, refetchType: "none" });
  return queryClient.fetchQuery(meQueryOptions);
}

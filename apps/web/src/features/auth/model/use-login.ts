"use client";

import type { LoginRequest } from "@packages/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { signIn } from "./session";

export function useLogin() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: LoginRequest) => signIn(queryClient, body),
  });
}

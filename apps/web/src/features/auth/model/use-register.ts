"use client";

import type { RegisterRequest } from "@packages/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { registerAndSignIn } from "./session";

export function useRegister() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: RegisterRequest) => registerAndSignIn(queryClient, body),
  });
}

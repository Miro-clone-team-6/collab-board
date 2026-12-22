"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";

import { meQueryOptions } from "@/entities/user";

import { AuthLoading } from "./AuthLoading";

export function RedirectIfAuthenticated({ children }: { children: ReactNode }) {
  const router = useRouter();
  const me = useQuery(meQueryOptions);

  useEffect(() => {
    if (me.data) router.replace("/");
  }, [me.data, router]);

  if (me.isPending || me.data) return <AuthLoading />;
  return children;
}

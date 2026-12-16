"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";

import { meQueryOptions } from "@/entities/user";

import { AuthLoading } from "./AuthLoading";

export function RequireAuth({ children }: { children: ReactNode }) {
  const router = useRouter();
  const me = useQuery(meQueryOptions);
  const guest = me.isSuccess && me.data === null;

  useEffect(() => {
    if (guest) router.replace("/login");
  }, [guest, router]);

  if (!me.data) return <AuthLoading />;
  return children;
}

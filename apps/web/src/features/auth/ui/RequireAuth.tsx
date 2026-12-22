"use client";

import { Button } from "@packages/ui/components";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";

import { meQueryOptions } from "@/entities/user";

import { AUTH_FORM_FALLBACK } from "../model/messages";
import { AuthLoading } from "./AuthLoading";

export function RequireAuth({ children }: { children: ReactNode }) {
  const router = useRouter();
  const me = useQuery(meQueryOptions);
  const guest = me.isSuccess && me.data === null;

  useEffect(() => {
    if (guest) router.replace("/login");
  }, [guest, router]);

  if (me.isPending) return <AuthLoading />;

  if (me.isError) {
    const message = me.error.message.trim() || AUTH_FORM_FALLBACK;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas-bg px-4">
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
        <Button type="button" loading={me.isFetching} onClick={() => void me.refetch()}>
          Повторить
        </Button>
      </div>
    );
  }

  if (!me.data) return <AuthLoading />;
  return children;
}

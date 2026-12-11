"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { AuthLoading } from "./AuthLoading";
import { useAuth } from "./AuthProvider";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();

  useEffect(() => {
    if (status !== "anonymous") return;
    const current = `${pathname}${search.size > 0 ? `?${search.toString()}` : ""}`;
    router.replace(`/login?next=${encodeURIComponent(current)}`);
  }, [pathname, router, search, status]);

  if (status !== "authenticated") return <AuthLoading />;
  return children;
}

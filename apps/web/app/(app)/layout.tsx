import { Suspense } from "react";

import { RequireAuth } from "@/features/auth";

export default function PrivateLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas-bg text-sm text-muted-foreground">
          Загрузка…
        </div>
      }
    >
      <RequireAuth>{children}</RequireAuth>
    </Suspense>
  );
}

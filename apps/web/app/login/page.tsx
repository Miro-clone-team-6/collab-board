import { Suspense } from "react";

import { LoginPage } from "@/_pages/login";

export const metadata = {
  title: "Вход — CollabBoard",
};

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas-bg text-sm text-muted-foreground">
          Загрузка…
        </div>
      }
    >
      <LoginPage />
    </Suspense>
  );
}

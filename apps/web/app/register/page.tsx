import { Suspense } from "react";

import { RegisterPage } from "@/_pages/register";

export const metadata = {
  title: "Регистрация — CollabBoard",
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
      <RegisterPage />
    </Suspense>
  );
}

import type { ReactNode } from "react";

import { BoardPreview } from "./BoardPreview";

export function AuthScreen({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <BoardPreview />
      <main className="flex items-center justify-center bg-background px-6 py-12">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}

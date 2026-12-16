"use client";

import { Button } from "@packages/ui/components";

export function AuthAlternatives() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        или
        <span className="h-px flex-1 bg-border" />
      </div>
      <Button type="button" variant="outline" className="h-10 w-full" disabled>
        Войти через Google
      </Button>
      <Button type="button" variant="outline" className="h-10 w-full" disabled>
        Войти через GitHub
      </Button>
    </div>
  );
}

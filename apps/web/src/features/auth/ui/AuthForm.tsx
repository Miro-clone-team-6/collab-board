import { Button } from "@packages/ui/components";
import type { FormEvent, ReactNode } from "react";

import { AuthAlternatives } from "./AuthAlternatives";
import { AuthScreen } from "./AuthScreen";

type AuthFormProps = {
  title: string;
  description: string;
  formError: string | null;
  isPending: boolean;
  submitLabel: string;
  footer: ReactNode;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
};

export function AuthForm({
  title,
  description,
  formError,
  isPending,
  submitLabel,
  footer,
  onSubmit,
  children,
}: AuthFormProps) {
  return (
    <AuthScreen>
      <form className="flex flex-col gap-5" onSubmit={onSubmit} noValidate>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>

        {formError ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {formError}
          </p>
        ) : null}

        {children}

        <Button type="submit" className="h-10 w-full" loading={isPending}>
          {submitLabel}
        </Button>

        <AuthAlternatives />

        {footer}
      </form>
    </AuthScreen>
  );
}

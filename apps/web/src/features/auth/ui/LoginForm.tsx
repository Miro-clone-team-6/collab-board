"use client";

import { Button, Field, Input, PasswordInput } from "@packages/ui/components";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { meQueryOptions } from "@/entities/user";

import {
  type AuthFormError,
  authFormError,
  hasFieldErrors,
  loginFieldErrors,
} from "../model/field-errors";
import { useLogin } from "../model/use-login";
import { AuthAlternatives } from "./AuthAlternatives";
import { AuthLoading } from "./AuthLoading";
import { AuthScreen } from "./AuthScreen";

export function LoginForm() {
  const me = useQuery(meQueryOptions);
  const login = useLogin();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<AuthFormError>({ form: null, fields: {} });
  const submitting = useRef(false);

  useEffect(() => {
    if (me.data) router.replace("/");
  }, [me.data, router]);

  if (me.isPending || me.data) return <AuthLoading />;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const fields = loginFieldErrors({ email, password });
    if (hasFieldErrors(fields)) {
      setError({ form: null, fields });
      return;
    }

    submitting.current = true;
    try {
      await login.mutateAsync({ email, password });
      router.replace("/");
    } catch (caught) {
      setError(authFormError(caught, "login"));
    } finally {
      submitting.current = false;
    }
  }

  return (
    <AuthScreen>
      <form className="flex flex-col gap-5" onSubmit={(event) => void onSubmit(event)} noValidate>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">С возвращением</h1>
          <p className="mt-1 text-sm text-muted-foreground">Войдите в аккаунт</p>
        </div>

        {error.form ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error.form}
          </p>
        ) : null}

        <Field label="Почта" htmlFor="login-email">
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="имя@компания.ru"
            className="h-10"
            value={email}
            aria-invalid={Boolean(error.fields.email)}
            disabled={login.isPending}
            onChange={(event) => setEmail(event.target.value)}
          />
          <FieldError message={error.fields.email} />
        </Field>

        <Field
          label="Пароль"
          htmlFor="login-password"
          action={
            <button
              type="button"
              className="text-primary hover:underline"
              onClick={() =>
                setError({ form: "Сброс пароля пока недоступен.", fields: error.fields })
              }
            >
              Забыли пароль?
            </button>
          }
        >
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            placeholder="••••••••"
            showLabel="Показать пароль"
            hideLabel="Скрыть пароль"
            value={password}
            aria-invalid={Boolean(error.fields.password)}
            disabled={login.isPending}
            onChange={(event) => setPassword(event.target.value)}
          />
          <FieldError message={error.fields.password} />
        </Field>

        <button
          type="button"
          className="flex items-center gap-2 self-start text-sm text-muted-foreground"
          onClick={() =>
            setError({ form: "«Запомнить меня» пока недоступно.", fields: error.fields })
          }
        >
          <span aria-hidden className="size-4 rounded border border-input bg-background" />
          Запомнить меня
        </button>

        <Button type="submit" className="h-10 w-full" loading={login.isPending}>
          Войти
        </Button>

        <AuthAlternatives />

        <p className="text-center text-sm text-muted-foreground">
          Нет аккаунта?{" "}
          <Link href="/register" className="font-medium text-primary hover:underline">
            Зарегистрироваться
          </Link>
        </p>
      </form>
    </AuthScreen>
  );
}

function FieldError({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

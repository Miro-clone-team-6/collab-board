"use client";

import { Field, Input, PasswordInput } from "@packages/ui/components";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";

import {
  type AuthField,
  type AuthFieldErrors,
  hasFieldErrors,
  loginFieldErrors,
  visibleAuthFormError,
  withoutAuthFieldError,
} from "../model/field-errors";
import { consumeLoginNotice, peekLoginNotice } from "../model/login-notice";
import { useLogin } from "../model/use-login";
import { AuthForm } from "./AuthForm";
import { FieldError } from "./FieldError";

export function LoginForm() {
  const login = useLogin();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [clientFields, setClientFields] = useState<AuthFieldErrors>({});
  const [clearedFields, setClearedFields] = useState<AuthFieldErrors>({});
  const [notice, setNotice] = useState<string | null>(() => peekLoginNotice());
  const error = visibleAuthFormError({
    clientFields,
    notice,
    mutationError: login.error,
    mode: "login",
    clearedFields,
  });

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      consumeLoginNotice();
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, []);

  function clearFieldError(field: AuthField) {
    setClientFields((fields) => withoutAuthFieldError(fields, field));
    setClearedFields((fields) => ({ ...fields, [field]: "cleared" }));
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (login.isPending) return;

    const fields = loginFieldErrors({ email, password });
    if (hasFieldErrors(fields)) {
      login.reset();
      setClientFields(fields);
      setClearedFields({});
      setNotice(null);
      return;
    }

    setClientFields({});
    setClearedFields({});
    setNotice(null);
    consumeLoginNotice();
    login.mutate({ email, password }, { onSuccess: () => router.replace("/") });
  }

  return (
    <AuthForm
      title="С возвращением"
      description="Войдите в аккаунт"
      formError={error.form}
      isPending={login.isPending}
      submitLabel="Войти"
      onSubmit={onSubmit}
      footer={
        <p className="text-center text-sm text-muted-foreground">
          Нет аккаунта?{" "}
          <Link href="/register" className="font-medium text-primary hover:underline">
            Зарегистрироваться
          </Link>
        </p>
      }
    >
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
          onChange={(event) => {
            setEmail(event.target.value);
            clearFieldError("email");
          }}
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
            onClick={() => setNotice("Сброс пароля пока недоступен.")}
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
          onChange={(event) => {
            setPassword(event.target.value);
            clearFieldError("password");
          }}
        />
        <FieldError message={error.fields.password} />
      </Field>

      <button
        type="button"
        disabled
        className="flex items-center gap-2 self-start text-sm text-muted-foreground disabled:pointer-events-none disabled:opacity-50"
      >
        <span aria-hidden className="size-4 rounded border border-input bg-background" />
        Запомнить меня
      </button>
    </AuthForm>
  );
}

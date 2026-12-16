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
  registerFieldErrors,
} from "../model/field-errors";
import { useRegister } from "../model/use-register";
import { AuthAlternatives } from "./AuthAlternatives";
import { AuthLoading } from "./AuthLoading";
import { AuthScreen } from "./AuthScreen";

export function RegisterForm() {
  const me = useQuery(meQueryOptions);
  const register = useRegister();
  const router = useRouter();
  const [name, setName] = useState("");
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

    const fields = registerFieldErrors({ name, email, password });
    if (hasFieldErrors(fields)) {
      setError({ form: null, fields });
      return;
    }

    submitting.current = true;
    try {
      await register.mutateAsync({ name, email, password });
      router.replace("/");
    } catch (caught) {
      setError(authFormError(caught, "register"));
    } finally {
      submitting.current = false;
    }
  }

  return (
    <AuthScreen>
      <form className="flex flex-col gap-5" onSubmit={(event) => void onSubmit(event)} noValidate>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Создайте аккаунт</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Зарегистрируйтесь, чтобы работать вместе
          </p>
        </div>

        {error.form ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error.form}
          </p>
        ) : null}

        <Field label="Имя" htmlFor="register-name">
          <Input
            id="register-name"
            autoComplete="name"
            placeholder="Анна Иванова"
            className="h-10"
            value={name}
            aria-invalid={Boolean(error.fields.name)}
            disabled={register.isPending}
            onChange={(event) => setName(event.target.value)}
          />
          <FieldError message={error.fields.name} />
        </Field>

        <Field label="Почта" htmlFor="register-email">
          <Input
            id="register-email"
            type="email"
            autoComplete="email"
            placeholder="имя@компания.ru"
            className="h-10"
            value={email}
            aria-invalid={Boolean(error.fields.email)}
            disabled={register.isPending}
            onChange={(event) => setEmail(event.target.value)}
          />
          <FieldError message={error.fields.email} />
        </Field>

        <Field label="Пароль" htmlFor="register-password">
          <PasswordInput
            id="register-password"
            autoComplete="new-password"
            placeholder="не короче 8 символов"
            showLabel="Показать пароль"
            hideLabel="Скрыть пароль"
            value={password}
            aria-invalid={Boolean(error.fields.password)}
            disabled={register.isPending}
            onChange={(event) => setPassword(event.target.value)}
          />
          <FieldError message={error.fields.password} />
        </Field>

        <Button type="submit" className="h-10 w-full" loading={register.isPending}>
          Создать аккаунт
        </Button>

        <AuthAlternatives />

        <p className="text-center text-sm text-muted-foreground">
          Уже есть аккаунт?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Войти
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

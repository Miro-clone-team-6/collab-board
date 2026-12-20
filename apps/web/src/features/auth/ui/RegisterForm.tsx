"use client";

import { Field, Input, PasswordInput } from "@packages/ui/components";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";

import {
  type AuthField,
  type AuthFieldErrors,
  hasFieldErrors,
  registerFieldErrors,
  visibleAuthFormError,
  withoutAuthFieldError,
} from "../model/field-errors";
import { rememberLoginNotice } from "../model/login-notice";
import { REGISTER_SIGNED_IN_FAILED } from "../model/messages";
import { useRegister } from "../model/use-register";
import { AuthForm } from "./AuthForm";
import { FieldError } from "./FieldError";

export function RegisterForm() {
  const register = useRegister();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [clientFields, setClientFields] = useState<AuthFieldErrors>({});
  const [clearedFields, setClearedFields] = useState<AuthFieldErrors>({});
  const error = visibleAuthFormError({
    clientFields,
    notice: null,
    mutationError: register.error,
    mode: "register",
    clearedFields,
  });

  useEffect(() => {
    if (!(register.error instanceof Error)) return;
    if (register.error.message !== REGISTER_SIGNED_IN_FAILED) return;

    rememberLoginNotice(REGISTER_SIGNED_IN_FAILED);
    router.replace("/login");
  }, [register.error, router]);

  function clearFieldError(field: AuthField) {
    setClientFields((fields) => withoutAuthFieldError(fields, field));
    setClearedFields((fields) => ({ ...fields, [field]: "cleared" }));
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (register.isPending) return;

    const fields = registerFieldErrors({ name, email, password });
    if (hasFieldErrors(fields)) {
      register.reset();
      setClientFields(fields);
      setClearedFields({});
      return;
    }

    setClientFields({});
    setClearedFields({});
    register.mutate({ name, email, password }, { onSuccess: () => router.replace("/") });
  }

  return (
    <AuthForm
      title="Создайте аккаунт"
      description="Зарегистрируйтесь, чтобы работать вместе"
      formError={error.form}
      isPending={register.isPending}
      submitLabel="Создать аккаунт"
      onSubmit={onSubmit}
      footer={
        <p className="text-center text-sm text-muted-foreground">
          Уже есть аккаунт?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Войти
          </Link>
        </p>
      }
    >
      <Field label="Имя" htmlFor="register-name">
        <Input
          id="register-name"
          autoComplete="name"
          placeholder="Анна Иванова"
          className="h-10"
          value={name}
          aria-invalid={Boolean(error.fields.name)}
          disabled={register.isPending}
          onChange={(event) => {
            setName(event.target.value);
            clearFieldError("name");
          }}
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
          onChange={(event) => {
            setEmail(event.target.value);
            clearFieldError("email");
          }}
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
          onChange={(event) => {
            setPassword(event.target.value);
            clearFieldError("password");
          }}
        />
        <FieldError message={error.fields.password} />
      </Field>
    </AuthForm>
  );
}

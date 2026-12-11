"use client";

import { Button, Field, PasswordInput, Typography } from "@packages/ui/components";
import { KeyRound, Lock, RotateCcw, SquareCheck } from "lucide-react";

import type { PasswordDraft } from "../model/draft";
import { SettingsCard, SettingsCardFooter } from "./SettingsCard";

export function PasswordForm({
  value,
  message,
  error,
  onChange,
  onSubmit,
}: {
  value: PasswordDraft;
  message: string | null;
  error: string | null;
  onChange: (next: PasswordDraft) => void;
  onSubmit: () => void;
}) {
  const invalid = error !== null;

  return (
    <section className="flex flex-col gap-3 border-t pt-8">
      <div>
        <Typography as="h2" variant="h3">
          Смена пароля
        </Typography>
        <p className="mt-1 text-sm text-muted-foreground">
          Проверка только в браузере. В базу пароль не пишется.
        </p>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <SettingsCard>
          <Field label="Текущий пароль" htmlFor="current-password">
            <PasswordInput
              id="current-password"
              autoComplete="current-password"
              icon={<Lock className="size-4" />}
              className="bg-muted/50"
              showLabel="Показать пароль"
              hideLabel="Скрыть пароль"
              value={value.current}
              aria-invalid={invalid && !value.current}
              onChange={(event) => onChange({ ...value, current: event.target.value })}
            />
          </Field>
          <div className="grid gap-4 @md:grid-cols-2">
            <Field label="Новый пароль" htmlFor="new-password">
              <PasswordInput
                id="new-password"
                icon={<KeyRound className="size-4" />}
                className="bg-muted/50"
                autoComplete="new-password"
                showLabel="Показать пароль"
                hideLabel="Скрыть пароль"
                placeholder="8+ символов"
                value={value.next}
                aria-invalid={invalid}
                onChange={(event) => onChange({ ...value, next: event.target.value })}
              />
            </Field>
            <Field label="Повтор пароля" htmlFor="confirm-password">
              <PasswordInput
                id="confirm-password"
                icon={<SquareCheck className="size-4" />}
                className="bg-muted/50"
                autoComplete="new-password"
                showLabel="Показать пароль"
                hideLabel="Скрыть пароль"
                placeholder="Ещё раз"
                value={value.confirm}
                aria-invalid={invalid}
                onChange={(event) => onChange({ ...value, confirm: event.target.value })}
              />
            </Field>
          </div>
          <SettingsCardFooter className="flex-col items-stretch @md:flex-row @md:items-center">
            <p className={error ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
              {error ?? "Не меньше 8 символов, одна цифра и один символ."}
            </p>
            <Button type="submit" variant="secondary" className="shrink-0 @md:ml-auto">
              <RotateCcw aria-hidden="true" />
              Обновить пароль
            </Button>
          </SettingsCardFooter>
          {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
        </SettingsCard>
      </form>
    </section>
  );
}

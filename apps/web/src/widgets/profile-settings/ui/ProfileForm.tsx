"use client";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  buttonVariants,
  Field,
  Input,
  SettingsCardFooter,
  SettingsCardHeader,
  Textarea,
} from "@packages/ui/components";
import { AtSign, Check, Mail, Upload, UserRound } from "lucide-react";
import { type ReactNode, useRef } from "react";

import { BIO_LIMIT, type ProfileDraft } from "../model/draft";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";

  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function IconInput({
  id,
  icon,
  value,
  onChange,
  autoComplete,
  type = "text",
  className,
}: {
  id: string;
  icon: ReactNode;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  type?: string;
  className?: string;
}) {
  return (
    <div className="relative">
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      >
        {icon}
      </span>
      <Input
        id={id}
        type={type}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={className ?? "h-10 bg-card pl-8 dark:bg-card"}
      />
    </div>
  );
}

export function ProfileForm({
  value,
  saved,
  message,
  onChange,
  onPhotoError,
  photoError,
  onSave,
  onReset,
}: {
  value: ProfileDraft;
  saved: ProfileDraft;
  message: string | null;
  photoError: string | null;
  onChange: (next: ProfileDraft) => void;
  onPhotoError: (message: string | null) => void;
  onSave: () => void;
  onReset: () => void;
}) {
  const emailRef = useRef<HTMLInputElement>(null);
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);

  function update(patch: Partial<ProfileDraft>) {
    onChange({ ...value, ...patch });
  }

  function onPhoto(file: File | undefined) {
    if (!file) return;

    const accepted =
      file.type === "image/png" || file.type === "image/jpeg" || file.type === "image/gif";
    if (!accepted || file.size > MAX_PHOTO_BYTES) {
      onPhotoError("Нужен PNG, JPG или GIF до 5 МБ.");
      return;
    }

    onPhotoError(null);
    update({ photoUrl: URL.createObjectURL(file) });
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <SettingsCardHeader
        title="Публичный профиль"
        titleVariant="section-strong"
        description="Имя и описание видны на курсорах и карточках доски."
      >
        <Badge variant="secondary" className="shrink-0 gap-1.5">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
          На доске
        </Badge>
      </SettingsCardHeader>

      <div className="flex flex-col items-start gap-4 rounded-xl border bg-card p-4 @sm:flex-row @sm:items-center">
        <Avatar className="size-20 bg-sticky-blue after:border-transparent">
          {value.photoUrl ? <AvatarImage src={value.photoUrl} alt="" /> : null}
          <AvatarFallback className="bg-sticky-blue text-xl font-semibold text-blue-700">
            {initials(value.displayName || value.fullName)}
          </AvatarFallback>
        </Avatar>
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3 text-sm">
            <label
              className={buttonVariants({
                variant: "secondary",
                size: "sm",
                className: "cursor-pointer focus-within:ring-3 focus-within:ring-ring/50",
              })}
            >
              <Upload aria-hidden="true" />
              Загрузить фото
              <input
                type="file"
                accept="image/png,image/jpeg,image/gif"
                className="sr-only"
                onChange={(event) => {
                  onPhoto(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </label>
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-destructive"
              disabled={!value.photoUrl}
              onClick={() => update({ photoUrl: null })}
            >
              Удалить
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">PNG, JPG или GIF до 5 МБ. Лучше 400×400.</p>
          {photoError ? <p className="text-xs text-destructive">{photoError}</p> : null}
        </div>
      </div>

      <Field label="Полное имя" htmlFor="full-name" action="Обязательно">
        <IconInput
          id="full-name"
          icon={<UserRound className="size-4" />}
          autoComplete="name"
          value={value.fullName}
          onChange={(fullName) => update({ fullName })}
        />
      </Field>

      <Field
        label="Рабочая почта"
        htmlFor="work-email"
        hint="Для входа, приглашений и срочных уведомлений."
        action={
          <button
            type="button"
            className="font-medium text-primary"
            onClick={() => emailRef.current?.focus()}
          >
            Сменить почту
          </button>
        }
      >
        <div className="relative">
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          >
            <Mail className="size-4" />
          </span>
          <Input
            ref={emailRef}
            id="work-email"
            type="email"
            autoComplete="email"
            value={value.email}
            onChange={(event) => update({ email: event.target.value })}
            className="h-10 bg-muted pr-32 pl-8 text-muted-foreground dark:bg-muted"
          />
          {value.email === saved.email && saved.email.length > 0 ? (
            <Badge className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 bg-success/15 text-success">
              Подтверждена
            </Badge>
          ) : null}
        </div>
      </Field>

      <Field
        label="Отображаемое имя"
        htmlFor="display-name"
        hint="Так вас видят на курсорах и стикерах."
      >
        <IconInput
          id="display-name"
          icon={<AtSign className="size-4" />}
          value={value.displayName}
          onChange={(displayName) => update({ displayName })}
        />
      </Field>

      <Field
        label="О себе"
        htmlFor="bio"
        action={`${value.bio.length}/${BIO_LIMIT}`}
        hint="Необязательно."
      >
        <Textarea
          id="bio"
          className="bg-card dark:bg-card"
          maxLength={BIO_LIMIT}
          value={value.bio}
          onChange={(event) => update({ bio: event.target.value })}
        />
      </Field>

      <CanvasPreview name={value.displayName || value.fullName} />

      <SettingsCardFooter className="flex-wrap">
        <Button type="submit" disabled={!dirty || value.fullName.trim().length === 0}>
          <Check />
          Сохранить
        </Button>
        {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
        <Button
          type="button"
          variant="ghost"
          className="ml-auto"
          disabled={!dirty}
          onClick={onReset}
        >
          Сбросить
        </Button>
      </SettingsCardFooter>
    </form>
  );
}

function CanvasPreview({ name }: { name: string }) {
  return (
    <div className="rounded-xl bg-accent/60 p-4 dark:bg-accent/30">
      <div className="mb-3 flex items-center justify-between gap-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
        <span>Превью холста</span>
        <span>Как на доске</span>
      </div>
      <div className="relative h-32 overflow-hidden rounded-lg border bg-card">
        <div className="absolute top-4 left-4 max-w-44 -rotate-2 rounded-md bg-sticky-yellow p-2 text-xs text-slate-900 shadow-sm">
          <p className="text-[10px] font-semibold tracking-wide text-slate-600 uppercase">Стикер</p>
          <p className="mt-1">Общая доска для схемы и заметок.</p>
        </div>
        <div className="absolute top-12 right-6 flex items-center gap-1.5 text-xs">
          <span className="size-2 rounded-full bg-primary" />
          <span className="rounded-full bg-primary px-2 py-0.5 text-primary-foreground">
            {name || "Вы"}
          </span>
        </div>
      </div>
    </div>
  );
}

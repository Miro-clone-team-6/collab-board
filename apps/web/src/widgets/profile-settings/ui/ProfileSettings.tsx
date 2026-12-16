"use client";

import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Typography,
} from "@packages/ui/components";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  Blocks,
  ChevronRight,
  Palette,
  Shield,
  Sparkles,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { meQueryOptions } from "@/entities/user";
import { PromoCard } from "@/shared/ui/promo-card/PromoCard";
import { SettingsNav, SettingsNavItem } from "@/shared/ui/settings-nav/SettingsNav";
import {
  createProfileDraft,
  emptyPassword,
  type PasswordDraft,
  type ProfileDraft,
  passwordError,
} from "../model/draft";
import { PasswordForm } from "./PasswordForm";
import { ProfileForm } from "./ProfileForm";

const sections = [
  { id: "profile", label: "Профиль", icon: UserRound },
  { id: "account", label: "Аккаунт", icon: Shield, badge: "2FA" },
  { id: "notifications", label: "Уведомления", icon: Bell, indicator: "warning" },
  { id: "appearance", label: "Оформление", icon: Palette },
  { id: "integrations", label: "Интеграции", icon: Blocks, indicator: "success" },
] as const;

type SectionId = (typeof sections)[number]["id"];

const sectionCopy: Record<Exclude<SectionId, "profile">, string> = {
  account: "Пароль, почта и второй фактор появятся вместе с API личного кабинета.",
  notifications: "Письма и уведомления о досках можно будет выбрать здесь.",
  appearance: "Тема уже переключается в шапке. Остальные параметры оформления — позже.",
  integrations: "Подключения к внешним сервисам появятся отдельно.",
};

export function ProfileSettings() {
  const { data: user, isPending } = useQuery(meQueryOptions);

  return (
    <ProfileSettingsFrame
      profile={
        user ? (
          <ProfileEditor user={user} />
        ) : (
          <p className="text-sm text-muted-foreground">
            {isPending ? "Загрузка…" : "Не удалось загрузить профиль."}
          </p>
        )
      }
    />
  );
}

function ProfileSettingsFrame({ profile }: { profile: ReactNode }) {
  const [section, setSection] = useState<SectionId>("profile");

  return (
    <div className="@container mx-auto flex w-full max-w-[50rem] flex-col gap-8">
      <header className="border-b pb-6">
        <p className="flex items-center gap-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
          Личный кабинет
          <ChevronRight className="size-3" />
          Профиль
        </p>
        <Typography as="h1" variant="h1" className="mt-2">
          Настройки
        </Typography>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Профиль, имя на доске и данные для входа.
        </p>
      </header>

      <div className="flex flex-col gap-8 @2xl:flex-row @2xl:items-start">
        <div className="flex flex-col gap-4 @2xl:w-52 @2xl:shrink-0">
          <SettingsNav className="grid @sm:grid-cols-2 @2xl:flex lg:w-full">
            {sections.map((item) => {
              const Icon = item.icon;

              return (
                <SettingsNavItem
                  key={item.id}
                  active={section === item.id}
                  {...("indicator" in item ? { indicator: item.indicator } : {})}
                  onClick={() => setSection(item.id)}
                >
                  <Icon className="size-4" />
                  {item.label}
                  {"badge" in item ? (
                    <Badge variant="secondary" className="ml-auto">
                      {item.badge}
                    </Badge>
                  ) : null}
                </SettingsNavItem>
              );
            })}
          </SettingsNav>
          <PromoCard>
            <p className="flex items-center gap-1.5 font-medium">
              <Sparkles className="size-4 text-generation" />
              Совместная работа
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Курсоры и присутствие на доске появятся вместе с совместным редактированием.
            </p>
          </PromoCard>
        </div>

        <div className={section === "profile" ? "flex min-w-0 flex-1 flex-col gap-8" : "hidden"}>
          {profile}
        </div>
        {section === "profile" ? null : (
          <div className="flex min-w-0 flex-1 flex-col gap-8">
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle as="h2">
                  {sections.find((item) => item.id === section)?.label ?? ""}
                </CardTitle>
                <CardDescription>{sectionCopy[section]}</CardDescription>
              </CardHeader>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

function ProfileEditor({ user }: { user: { name: string; email: string } }) {
  const savedPhoto = useRef<string | null>(null);
  const [saved, setSaved] = useState<ProfileDraft>(() =>
    createProfileDraft(user.name, user.email || undefined),
  );
  const [draft, setDraft] = useState<ProfileDraft>(() =>
    createProfileDraft(user.name, user.email || undefined),
  );
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [password, setPassword] = useState<PasswordDraft>(emptyPassword);
  const [passwordErrorMessage, setPasswordErrorMessage] = useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const draftPhoto = useRef<string | null>(null);

  useEffect(() => {
    draftPhoto.current = draft.photoUrl;
  }, [draft.photoUrl]);

  useEffect(
    () => () => {
      const saved = savedPhoto.current;
      const draft = draftPhoto.current;

      if (saved) URL.revokeObjectURL(saved);
      if (draft && draft !== saved) URL.revokeObjectURL(draft);
    },
    [],
  );

  function releaseUnsavedPhoto(current: ProfileDraft) {
    if (current.photoUrl && current.photoUrl !== savedPhoto.current) {
      URL.revokeObjectURL(current.photoUrl);
    }
  }

  function changeDraft(next: ProfileDraft) {
    setDraft((current) => {
      if (
        current.photoUrl &&
        current.photoUrl !== next.photoUrl &&
        current.photoUrl !== savedPhoto.current
      ) {
        URL.revokeObjectURL(current.photoUrl);
      }
      return next;
    });
    setProfileMessage(null);
  }

  function saveProfile() {
    if (draft.fullName.trim().length === 0) return;
    if (savedPhoto.current && savedPhoto.current !== draft.photoUrl) {
      URL.revokeObjectURL(savedPhoto.current);
    }
    savedPhoto.current = draft.photoUrl;
    setSaved(draft);
    setProfileMessage("Черновик сохранён в этой вкладке. В базу он пока не пишется.");
  }

  function resetProfile() {
    setDraft((current) => {
      releaseUnsavedPhoto(current);
      return saved;
    });
    setPhotoError(null);
    setProfileMessage(null);
  }

  function submitPassword() {
    const nextError = passwordError(password);
    setPasswordErrorMessage(nextError);
    if (nextError) {
      setPasswordMessage(null);
      return;
    }

    setPassword(emptyPassword);
    setPasswordMessage("Пароль принят и сразу очищен. Сохранение появится вместе с API.");
  }

  return (
    <>
      <ProfileForm
        value={draft}
        saved={saved}
        message={profileMessage}
        photoError={photoError}
        onChange={changeDraft}
        onPhotoError={setPhotoError}
        onSave={saveProfile}
        onReset={resetProfile}
      />
      <PasswordForm
        value={password}
        message={passwordMessage}
        error={passwordErrorMessage}
        onChange={(next) => {
          setPassword(next);
          setPasswordErrorMessage(null);
          setPasswordMessage(null);
        }}
        onSubmit={submitPassword}
      />
      <DeleteAccount />
    </>
  );
}

function DeleteAccount() {
  return (
    <section className="flex flex-col gap-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-destructive uppercase">
        <TriangleAlert className="size-3.5" />
        Необратимое действие
      </p>
      <Card
        tone="danger"
        className="gap-5 p-5 shadow-none @md:flex-row @md:items-center @md:justify-between"
      >
        <div className="flex min-w-0 flex-col gap-1">
          <CardTitle as="h2" className="text-destructive">
            Удалить аккаунт
          </CardTitle>
          <CardDescription>
            Профиль, доски и доступ участников будут удалены. Сейчас это только макет: кнопка
            выключена, пока нет API.
          </CardDescription>
        </div>
        <div className="flex shrink-0 items-center justify-end gap-3">
          <Button type="button" variant="destructive" disabled>
            Удалить аккаунт
          </Button>
        </div>
      </Card>
    </section>
  );
}

"use client";

import { Button, Input, NavbarActions, Navbar as NavbarRoot } from "@packages/ui/components";
import { useQuery } from "@tanstack/react-query";
import { Bell, CircleHelp, LogOut, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { meQueryOptions, UserAvatar } from "@/entities/user";
import { useLogout } from "@/features/auth";
import { ThemeToggle } from "@/features/toggle-theme";

const LOGOUT_FAILED = "Не удалось выйти. Сессия сохранена, попробуйте снова.";

/** `menu` стоит перед поиском: сюда страница передаёт кнопку мобильного меню. */
export function Navbar({ menu }: { menu?: ReactNode }) {
  const { data: user } = useQuery(meQueryOptions);
  const logout = useLogout();
  const router = useRouter();
  const logoutError = logout.isError ? logout.error.message.trim() || LOGOUT_FAILED : null;

  return (
    <>
      <NavbarRoot>
        {menu}
        <Input
          aria-label="Поиск"
          placeholder="Поиск досок, карточек, тегов..."
          startIcon={<Search />}
          wrapperClassName="min-w-0 flex-1"
          className="h-9 border-transparent bg-muted dark:bg-muted"
          disabled
        />
        <NavbarActions>
          <Button variant="ghost" size="icon" aria-label="Уведомления" disabled>
            <Bell className="size-4" />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Справка" disabled>
            <CircleHelp className="size-4" />
          </Button>
          <ThemeToggle />
          {user ? <UserAvatar user={user} /> : null}
          <Button
            variant="ghost"
            size="icon"
            aria-label="Выйти"
            aria-invalid={logoutError ? true : undefined}
            loading={logout.isPending}
            onClick={() => {
              logout.mutate(undefined, {
                onSuccess: () => {
                  router.replace("/login");
                },
              });
            }}
          >
            <LogOut className="size-4" />
          </Button>
        </NavbarActions>
      </NavbarRoot>
      {logoutError ? (
        <p role="alert" className="bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {logoutError}
        </p>
      ) : null}
    </>
  );
}

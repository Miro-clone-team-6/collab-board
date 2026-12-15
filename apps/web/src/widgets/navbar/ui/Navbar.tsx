"use client";

import { Button, Input, NavbarActions, Navbar as NavbarRoot } from "@packages/ui/components";
import { Bell, CircleHelp, LogOut, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { getCurrentUser, UserAvatar } from "@/entities/user";
import { useAuth } from "@/features/auth";
import { ThemeToggle } from "@/features/toggle-theme";

/** `menu` стоит перед поиском: сюда страница передаёт кнопку мобильного меню. */
export function Navbar({ menu }: { menu?: ReactNode }) {
  const user = getCurrentUser();
  const { logout } = useAuth();
  const router = useRouter();
  const [logoutError, setLogoutError] = useState<string | null>(null);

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
          <UserAvatar user={user} />
          <Button
            variant="ghost"
            size="icon"
            aria-label="Выйти"
            aria-invalid={logoutError ? true : undefined}
            onClick={() => {
              setLogoutError(null);
              void logout().then((ended) => {
                if (ended) {
                  router.replace("/login");
                  return;
                }
                setLogoutError("Не удалось выйти. Сессия сохранена, попробуйте снова.");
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

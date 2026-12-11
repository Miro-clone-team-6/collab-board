"use client";

import { Button, Input, NavbarActions, Navbar as NavbarRoot } from "@packages/ui/components";
import { Bell, CircleHelp, Search } from "lucide-react";
import type { ReactNode } from "react";
import { getCurrentUser, UserAvatar } from "@/entities/user";
import { ThemeToggle } from "@/features/toggle-theme";

/** `menu` стоит перед поиском: сюда страница передаёт кнопку мобильного меню. */
export function Navbar({ menu }: { menu?: ReactNode }) {
  const user = getCurrentUser();

  return (
    <NavbarRoot>
      {menu}
      <Input
        aria-label="Поиск"
        placeholder="Поиск досок, карточек, тегов..."
        startIcon={<Search />}
        wrapperClassName="min-w-0 flex-1"
        className="h-9 border-transparent bg-muted focus-visible:border-ring"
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
      </NavbarActions>
    </NavbarRoot>
  );
}

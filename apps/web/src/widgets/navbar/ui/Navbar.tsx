"use client";

import { Button, NavbarActions, Navbar as NavbarRoot, NavbarSearch } from "@packages/ui/components";
import { Bell, CircleHelp } from "lucide-react";
import type { ReactNode } from "react";
import { getCurrentUser, UserAvatar } from "@/entities/user";
import { ThemeToggle } from "@/features/toggle-theme";

/** `menu` стоит перед поиском: сюда страница передаёт кнопку мобильного меню. */
export function Navbar({ menu }: { menu?: ReactNode }) {
  const user = getCurrentUser();

  return (
    <NavbarRoot>
      {menu}
      <NavbarSearch aria-label="Поиск" placeholder="Поиск досок, карточек, тегов..." disabled />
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

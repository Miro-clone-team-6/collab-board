"use client";

import { Button, NavbarActions, Navbar as NavbarRoot, NavbarSearch } from "@packages/ui/components";
import { Bell, CircleHelp } from "lucide-react";
import { getCurrentUser, UserAvatar } from "@/entities/user";
import { ThemeToggle } from "@/features/toggle-theme";

export function Navbar() {
  const user = getCurrentUser();

  return (
    <NavbarRoot>
      <NavbarSearch placeholder="Поиск досок, карточек, тегов..." disabled />
      <NavbarActions>
        <span className="relative">
          <Button variant="ghost" size="icon" aria-label="Уведомления" disabled>
            <Bell className="size-4" />
          </Button>
        </span>
        <Button variant="ghost" size="icon" aria-label="Справка" disabled>
          <CircleHelp className="size-4" />
        </Button>
        <ThemeToggle />
        <UserAvatar user={user} />
      </NavbarActions>
    </NavbarRoot>
  );
}

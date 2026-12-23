"use client";

import { Button, Drawer, DrawerContent, DrawerTrigger } from "@packages/ui/components";
import { Menu } from "lucide-react";
import { useEffect, useState } from "react";

import { SidebarPanel } from "./Sidebar";

/** Совпадает с брейкпоинтом `md`, на котором появляется постоянное меню. */
const DESKTOP_QUERY = "(min-width: 48rem)";

export function MobileSidebar() {
  const [open, setOpen] = useState(false);

  // На широком экране меню уже на месте: открытая панель не должна держать фокус и скролл.
  useEffect(() => {
    const desktop = window.matchMedia(DESKTOP_QUERY);
    const closeOnDesktop = () => {
      if (desktop.matches) setOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger
        render={
          <Button variant="ghost" size="icon" className="md:hidden" aria-label="Открыть меню" />
        }
      >
        <Menu className="size-4" />
      </DrawerTrigger>
      <DrawerContent
        title="Меню"
        // Переход по любой ссылке закрывает панель, в том числе на текущую страницу.
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) setOpen(false);
        }}
      >
        <SidebarPanel className="border-r-0" />
      </DrawerContent>
    </Drawer>
  );
}

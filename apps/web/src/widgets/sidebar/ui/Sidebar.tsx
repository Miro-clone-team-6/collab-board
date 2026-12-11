"use client";

import {
  SidebarBrand,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarItem,
  Sidebar as SidebarRoot,
} from "@packages/ui/components";
import {
  Clock,
  LayoutGrid,
  Settings,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreateBoardButton } from "@/features/create-board";
import { PromoCard } from "@/shared/ui/promo-card/PromoCard";

/** Постоянное меню слева. На узком экране вместо него `MobileSidebar`. */
export function Sidebar() {
  return <SidebarPanel className="hidden md:flex" />;
}

export function SidebarPanel({ className }: { className?: string }) {
  const pathname = usePathname();

  return (
    <SidebarRoot aria-label="Основная навигация" {...(className ? { className } : {})}>
      <SidebarHeader>
        <SidebarBrand>
          <Link href="/" className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Workflow className="size-4" />
            </span>
            CollabBoard
          </Link>
        </SidebarBrand>
        <CreateBoardButton />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Пространства</SidebarGroupLabel>
          <SidebarItem render={<Link href="/boards" />} active={pathname === "/boards"}>
            <LayoutGrid className="size-4" />
            Все доски
          </SidebarItem>
          <SidebarItem render={<Link href="/" />} active={pathname === "/"}>
            <Clock className="size-4" />
            Недавние
          </SidebarItem>
          <SidebarItem disabled>
            <Star className="size-4" />
            Избранное
          </SidebarItem>
          <SidebarItem disabled>
            <Share2 className="size-4" />
            Общие пространства
          </SidebarItem>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Архив и настройки</SidebarGroupLabel>
          <SidebarItem render={<Link href="/settings" />} active={pathname === "/settings"}>
            <Settings className="size-4" />
            Настройки
          </SidebarItem>
          <SidebarItem disabled>
            <Trash2 className="size-4" />
            Корзина
          </SidebarItem>
          <SidebarItem disabled>
            <SlidersHorizontal className="size-4" />
            Настройки пространства
          </SidebarItem>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <PromoCard>
          <p className="flex items-center gap-1.5 font-medium">
            <Sparkles className="size-4 text-generation" />
            CollabBoard AI
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Черновики схем и стикеров по описанию появятся позже.
          </p>
        </PromoCard>
      </SidebarFooter>
    </SidebarRoot>
  );
}

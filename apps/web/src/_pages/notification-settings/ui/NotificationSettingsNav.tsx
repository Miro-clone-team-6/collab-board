"use client";

import { SettingsNav, SettingsNavItem } from "@packages/ui/components";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAVIGATION_ITEMS } from "../model/constants/navigation-items";

export function NotificationSettingsNav() {
  const pathname = usePathname();

  return (
    <SettingsNav orientation="horizontal">
      {NAVIGATION_ITEMS.map(({ id, label, icon: Icon, href }) => {
        const active = href !== null && pathname === href;

        return (
          <SettingsNavItem
            key={id}
            active={active}
            disabled={href === null}
            render={href ? <Link href={href} /> : undefined}
          >
            <Icon aria-hidden="true" className={active ? "fill-current" : undefined} />
            {label}
          </SettingsNavItem>
        );
      })}
    </SettingsNav>
  );
}

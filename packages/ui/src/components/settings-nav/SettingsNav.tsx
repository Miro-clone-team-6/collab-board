import { cn } from "cn";
import type { ComponentProps } from "react";

import { Button } from "../button/Button";

function SettingsNav({ className, ...props }: ComponentProps<"nav">) {
  return (
    <nav
      data-slot="settings-nav"
      className={cn("flex w-56 shrink-0 flex-col gap-1", className)}
      {...props}
    />
  );
}

function SettingsNavItem({
  className,
  active = false,
  indicator,
  type = "button",
  children,
  ...props
}: ComponentProps<typeof Button> & {
  active?: boolean;
  indicator?: "success" | "warning";
}) {
  return (
    <Button
      {...props}
      type={type}
      variant={active ? "default" : "ghost"}
      aria-current={active ? "page" : undefined}
      data-slot="settings-nav-item"
      data-active={active}
      className={cn(
        "h-9 w-full justify-start gap-2 px-2.5 font-medium",
        !active && "text-muted-foreground",
        className,
      )}
    >
      {children}
      {indicator ? (
        <span
          aria-hidden
          className={cn(
            "ml-auto size-1.5 rounded-full",
            indicator === "success" ? "bg-success" : "bg-sticky-orange",
          )}
        />
      ) : null}
    </Button>
  );
}

export { SettingsNav, SettingsNavItem };

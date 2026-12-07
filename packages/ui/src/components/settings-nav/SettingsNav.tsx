import { cn } from "cn";
import type { ComponentProps } from "react";

import { Button } from "../button/Button";

function SettingsNav({ className, ...props }: ComponentProps<"nav">) {
  return (
    <nav
      aria-label="Settings"
      className={cn("flex items-center gap-2 overflow-x-auto py-1", className)}
      {...props}
    />
  );
}

function SettingsNavItem({
  active = false,
  className,
  children,
  ...props
}: ComponentProps<typeof Button> & { active?: boolean }) {
  return (
    <Button
      variant="ghost"
      aria-current={active ? "page" : undefined}
      data-active={active}
      className={cn(
        "h-10 gap-2 px-4 text-muted-foreground disabled:opacity-100",
        active && "bg-accent text-primary hover:bg-accent hover:text-primary",
        className,
      )}
      {...props}
    >
      {children}
      {active ? <span aria-hidden="true" className="size-1.5 rounded-full bg-current" /> : null}
    </Button>
  );
}

export { SettingsNav, SettingsNavItem };

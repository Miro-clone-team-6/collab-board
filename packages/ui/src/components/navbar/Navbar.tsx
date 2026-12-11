import { cn } from "cn";
import type { ComponentProps } from "react";

function Navbar({ className, ...props }: ComponentProps<"header">) {
  return (
    <header
      data-slot="navbar"
      className={cn("flex h-14 shrink-0 items-center gap-3 border-b bg-card px-4", className)}
      {...props}
    />
  );
}

function NavbarActions({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="navbar-actions"
      className={cn("ml-auto flex shrink-0 items-center gap-1", className)}
      {...props}
    />
  );
}

export { Navbar, NavbarActions };

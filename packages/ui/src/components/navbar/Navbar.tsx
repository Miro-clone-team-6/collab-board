import { cn } from "cn";
import { Search } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { Input } from "../input/Input";

function Navbar({ className, ...props }: ComponentProps<"header">) {
  return (
    <header
      data-slot="navbar"
      className={cn("flex h-14 shrink-0 items-center gap-3 border-b bg-background px-4", className)}
      {...props}
    />
  );
}

type NavbarSearchProps = ComponentProps<typeof Input> & {
  icon?: ReactNode;
};

function NavbarSearch({ className, icon, ...props }: NavbarSearchProps) {
  return (
    <div data-slot="navbar-search" className="relative min-w-0 flex-1">
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      >
        {icon ?? <Search className="size-4" />}
      </span>
      <Input
        className={cn("h-9 border-transparent bg-muted pl-8 focus-visible:border-ring", className)}
        {...props}
      />
    </div>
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

export { Navbar, NavbarActions, NavbarSearch };
export type { NavbarSearchProps };

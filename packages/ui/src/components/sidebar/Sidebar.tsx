import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { type ComponentProps, cloneElement, isValidElement, type ReactElement } from "react";

import { Button } from "../button/Button";

function Sidebar({ className, ...props }: ComponentProps<"aside">) {
  return (
    <aside
      data-slot="sidebar"
      className={cn(
        "flex h-full w-60 shrink-0 flex-col border-r bg-background px-3 py-4",
        className,
      )}
      {...props}
    />
  );
}

function SidebarHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div data-slot="sidebar-header" className={cn("flex flex-col gap-4", className)} {...props} />
  );
}

function SidebarBrand({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-brand"
      className={cn("flex items-center gap-2 px-1 text-sm font-semibold", className)}
      {...props}
    />
  );
}

function SidebarContent({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-content"
      className={cn("flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto py-4", className)}
      {...props}
    />
  );
}

function SidebarFooter({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="sidebar-footer" className={cn("mt-auto pt-3", className)} {...props} />;
}

function SidebarGroup({ className, ...props }: ComponentProps<"div">) {
  return (
    <div data-slot="sidebar-group" className={cn("flex flex-col gap-1", className)} {...props} />
  );
}

function SidebarGroupLabel({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      data-slot="sidebar-group-label"
      className={cn(
        "px-2 py-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase",
        className,
      )}
      {...props}
    />
  );
}

const sidebarItemVariants = cva(
  "inline-flex h-8 w-full items-center justify-start gap-2 rounded-lg px-2 text-sm font-medium transition-colors select-none",
  {
    variants: {
      active: {
        true: "",
        false: "text-muted-foreground hover:bg-muted hover:text-foreground",
      },
      appearance: {
        soft: "",
        solid: "",
      },
    },
    compoundVariants: [
      {
        active: true,
        appearance: "soft",
        class: "bg-transparent text-primary hover:bg-accent hover:text-primary",
      },
      {
        active: true,
        appearance: "solid",
        class: "bg-primary text-primary-foreground hover:bg-primary/90",
      },
    ],
    defaultVariants: {
      active: false,
      appearance: "soft",
    },
  },
);

type SidebarItemProps = Omit<ComponentProps<typeof Button>, "render"> &
  VariantProps<typeof sidebarItemVariants> & {
    render?: ReactElement<{
      className?: string;
      children?: ComponentProps<typeof Button>["children"];
      "data-slot"?: string;
      "data-active"?: string;
    }>;
  };

function SidebarItem({
  className,
  active = false,
  appearance = "soft",
  variant,
  render,
  children,
  ...props
}: SidebarItemProps) {
  const itemClass = cn(sidebarItemVariants({ active, appearance }), className);

  if (isValidElement(render)) {
    return cloneElement(render, {
      className: cn(itemClass, render.props.className),
      children,
      "data-slot": "sidebar-item",
      "data-active": active ? "true" : "false",
    });
  }

  return (
    <Button
      data-slot="sidebar-item"
      data-active={active}
      variant={variant ?? (active && appearance === "solid" ? "default" : "ghost")}
      className={itemClass}
      {...props}
    >
      {children}
    </Button>
  );
}

function SidebarPromo({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-promo"
      className={cn("rounded-xl bg-generation-subtle px-3 py-3 text-sm text-foreground", className)}
      {...props}
    />
  );
}

export {
  Sidebar,
  SidebarBrand,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarItem,
  SidebarPromo,
};
export type { SidebarItemProps };

"use client";

import { Button, buttonVariants } from "@packages/ui/components";
import { cn } from "cn";
import {
  type ComponentProps,
  cloneElement,
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
} from "react";

type Orientation = "vertical" | "horizontal";

const OrientationContext = createContext<Orientation>("vertical");

function SettingsNav({
  className,
  orientation = "vertical",
  ...props
}: ComponentProps<"nav"> & { orientation?: Orientation }) {
  return (
    <OrientationContext value={orientation}>
      <nav
        aria-label="Разделы настроек"
        data-slot="settings-nav"
        data-orientation={orientation}
        className={cn(
          "flex",
          orientation === "vertical"
            ? "w-full shrink-0 flex-col gap-1 lg:w-56"
            : "items-center gap-2 overflow-x-auto py-1",
          className,
        )}
        {...props}
      />
    </OrientationContext>
  );
}

type SettingsNavItemProps = Omit<ComponentProps<typeof Button>, "className" | "render"> & {
  className?: string;
  active?: boolean;
  indicator?: "success" | "warning";
  /** Элемент-ссылка вместо кнопки, например `<Link href="…" />`. */
  render?: ReactElement<{ className?: string; children?: ReactNode }> | undefined;
};

function SettingsNavItem({
  className,
  active = false,
  indicator,
  render,
  children,
  ...props
}: SettingsNavItemProps) {
  const vertical = useContext(OrientationContext) === "vertical";
  const itemClass = cn(
    "gap-2 font-medium",
    vertical ? "h-9 w-full justify-start px-2.5" : "h-10 px-4 disabled:opacity-100",
    !active && "text-muted-foreground",
    active &&
      "bg-accent text-primary hover:bg-accent hover:text-primary dark:text-accent-foreground dark:hover:bg-accent dark:hover:text-accent-foreground",
    className,
  );

  const content = (
    <>
      {children}
      {indicator ? (
        <span
          aria-hidden="true"
          className={cn(
            "ml-auto size-1.5 rounded-full",
            indicator === "success" ? "bg-success" : "bg-warning",
          )}
        />
      ) : null}
      {active && !indicator ? (
        <span
          aria-hidden="true"
          className={cn("size-1.5 rounded-full bg-current", vertical && "ml-auto")}
        />
      ) : null}
    </>
  );

  // Ссылка остаётся ссылкой: Button из Base UI навесил бы на неё role="button".
  if (render) {
    return cloneElement(render as ReactElement<Record<string, unknown>>, {
      ...props,
      className: cn(buttonVariants({ variant: "ghost" }), itemClass, render.props.className),
      children: content,
      "data-slot": "settings-nav-item",
      "data-active": active,
      "aria-current": active ? "page" : undefined,
    });
  }

  return (
    <Button
      type="button"
      {...props}
      variant="ghost"
      className={itemClass}
      data-slot="settings-nav-item"
      data-active={active}
      aria-current={active ? "true" : undefined}
    >
      {content}
    </Button>
  );
}

export { SettingsNav, SettingsNavItem };

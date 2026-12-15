"use client";

import { ContextMenu as Primitive } from "@base-ui/react/context-menu";
import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

import { typographyVariants } from "../typography/Typography";

const ContextMenu = Primitive.Root;
const ContextMenuTrigger = Primitive.Trigger;
const ContextMenuGroup = Primitive.Group;

type ContextMenuContentProps = Omit<ComponentProps<typeof Primitive.Popup>, "className"> & {
  className?: string | undefined;
  positionerProps?:
    | Pick<
        ComponentProps<typeof Primitive.Positioner>,
        "side" | "align" | "sideOffset" | "alignOffset" | "collisionPadding"
      >
    | undefined;
};

function ContextMenuContent({ className, positionerProps, ...props }: ContextMenuContentProps) {
  return (
    <Primitive.Portal>
      <Primitive.Positioner {...positionerProps} className="z-50">
        <Primitive.Popup
          data-slot="context-menu-content"
          className={cn(
            "max-h-[min(20rem,var(--available-height))] min-w-52 overflow-y-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-xl outline-none transition-all duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
            className,
          )}
          {...props}
        />
      </Primitive.Positioner>
    </Primitive.Portal>
  );
}

type ContextMenuItemProps = Omit<ComponentProps<typeof Primitive.Item>, "className"> & {
  className?: string | undefined;
  tone?: "default" | "destructive" | undefined;
  shortcut?: ReactNode | undefined;
};

function ContextMenuItem({
  className,
  tone = "default",
  shortcut,
  children,
  ...props
}: ContextMenuItemProps) {
  return (
    <Primitive.Item
      data-slot="context-menu-item"
      data-tone={tone}
      className={cn(
        "flex h-9 cursor-pointer items-center gap-2 rounded-md px-3 text-sm outline-none select-none transition-colors duration-150 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
        tone === "destructive"
          ? "text-destructive data-highlighted:bg-destructive-subtle data-highlighted:text-destructive-subtle-foreground"
          : "text-foreground data-highlighted:bg-muted",
        className,
      )}
      {...props}
    >
      <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
      {shortcut ? (
        <span className="ml-auto pl-3 text-xs text-muted-foreground">{shortcut}</span>
      ) : null}
    </Primitive.Item>
  );
}

function ContextMenuGroupLabel({
  className,
  ...props
}: Omit<ComponentProps<typeof Primitive.GroupLabel>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <Primitive.GroupLabel
      data-slot="context-menu-group-label"
      className={cn(
        typographyVariants({ variant: "section-label" }),
        "px-3 py-1.5 text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function ContextMenuSeparator({
  className,
  ...props
}: Omit<ComponentProps<typeof Primitive.Separator>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <Primitive.Separator
      data-slot="context-menu-separator"
      className={cn("my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

export {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuGroupLabel,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
};
export type { ContextMenuContentProps, ContextMenuItemProps };

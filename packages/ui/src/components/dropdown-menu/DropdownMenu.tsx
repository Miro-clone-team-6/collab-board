"use client";

import { Menu as Primitive } from "@base-ui/react/menu";
import { cn } from "cn";
import type { ComponentProps } from "react";

const DropdownMenu = Primitive.Root;
const DropdownMenuTrigger = Primitive.Trigger;
const DropdownMenuGroup = Primitive.Group;

type DropdownMenuContentProps = ComponentProps<typeof Primitive.Popup> & {
  positionerProps?: Pick<
    ComponentProps<typeof Primitive.Positioner>,
    "side" | "align" | "sideOffset" | "alignOffset" | "collisionPadding"
  >;
};

function DropdownMenuContent({ className, positionerProps, ...props }: DropdownMenuContentProps) {
  return (
    <Primitive.Portal>
      <Primitive.Positioner align="start" sideOffset={6} {...positionerProps} className="z-50">
        <Primitive.Popup
          data-slot="dropdown-menu-content"
          className={cn(
            "min-w-48 overflow-hidden rounded-xl border bg-popover p-1 text-popover-foreground shadow-xl outline-none transition-all duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
            className,
          )}
          {...props}
        />
      </Primitive.Positioner>
    </Primitive.Portal>
  );
}

type DropdownMenuItemProps = ComponentProps<typeof Primitive.Item> & {
  tone?: "default" | "destructive" | undefined;
};

function DropdownMenuItem({ className, tone = "default", ...props }: DropdownMenuItemProps) {
  return (
    <Primitive.Item
      data-slot="dropdown-menu-item"
      data-tone={tone}
      className={cn(
        "flex h-9 cursor-pointer items-center gap-2 rounded-md px-3 text-sm outline-none select-none transition-colors duration-150 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
        tone === "destructive"
          ? "text-destructive data-highlighted:bg-destructive-subtle data-highlighted:text-destructive"
          : "text-foreground data-highlighted:bg-muted",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof Primitive.GroupLabel>) {
  return (
    <Primitive.GroupLabel
      data-slot="dropdown-menu-label"
      className={cn(
        "px-3 py-1.5 text-[11px] font-semibold tracking-[0.05em] text-muted-foreground uppercase",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuSeparator({
  className,
  ...props
}: ComponentProps<typeof Primitive.Separator>) {
  return (
    <Primitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn("my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
};
export type { DropdownMenuContentProps, DropdownMenuItemProps };

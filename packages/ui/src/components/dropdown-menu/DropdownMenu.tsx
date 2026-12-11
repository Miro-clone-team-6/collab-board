"use client";

import { Menu as Primitive } from "@base-ui/react/menu";
import { cn } from "cn";
import type { ComponentProps } from "react";

const DropdownMenu = Primitive.Root;
const DropdownMenuTrigger = Primitive.Trigger;
const DropdownMenuGroup = Primitive.Group;

type DropdownMenuContentProps = Omit<ComponentProps<typeof Primitive.Popup>, "className"> & {
  className?: string | undefined;
  positionerProps?:
    | Pick<
        ComponentProps<typeof Primitive.Positioner>,
        "side" | "align" | "sideOffset" | "alignOffset" | "collisionPadding"
      >
    | undefined;
};

function DropdownMenuContent({ className, positionerProps, ...props }: DropdownMenuContentProps) {
  return (
    <Primitive.Portal>
      <Primitive.Positioner align="start" sideOffset={6} {...positionerProps} className="z-50">
        <Primitive.Popup
          data-slot="dropdown-menu-content"
          className={cn(
            "max-h-[min(15rem,var(--available-height))] min-w-48 overflow-y-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-xl outline-none transition-all duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
            className,
          )}
          {...props}
        />
      </Primitive.Positioner>
    </Primitive.Portal>
  );
}

type DropdownMenuItemProps = Omit<ComponentProps<typeof Primitive.Item>, "className"> & {
  className?: string | undefined;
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
          ? "text-destructive data-highlighted:bg-destructive-subtle data-highlighted:text-destructive-subtle-foreground"
          : "text-foreground data-highlighted:bg-muted",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuGroupLabel({
  className,
  ...props
}: Omit<ComponentProps<typeof Primitive.GroupLabel>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <Primitive.GroupLabel
      data-slot="dropdown-menu-group-label"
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
}: Omit<ComponentProps<typeof Primitive.Separator>, "className"> & {
  className?: string | undefined;
}) {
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
  DropdownMenuGroupLabel,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
};
export type { DropdownMenuContentProps, DropdownMenuItemProps };

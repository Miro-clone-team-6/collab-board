"use client";

import { Select as Primitive } from "@base-ui/react/select";
import { cn } from "cn";
import { Check, ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";

const Select = Primitive.Root;
const SelectValue = Primitive.Value;
const SelectGroup = Primitive.Group;

function SelectTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof Primitive.Trigger>) {
  return (
    <Primitive.Trigger
      data-slot="select-trigger"
      className={cn(
        "inline-flex h-11 w-full items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-sm text-foreground transition-colors duration-150 outline-none select-none hover:border-border-hover focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-50 data-placeholder:text-muted-foreground dark:bg-input/30",
        className,
      )}
      {...props}
    >
      {children}
      <Primitive.Icon className="flex shrink-0 text-muted-foreground">
        <ChevronDown aria-hidden="true" className="size-4" />
      </Primitive.Icon>
    </Primitive.Trigger>
  );
}

type SelectContentProps = ComponentProps<typeof Primitive.Popup> & {
  positionerProps?: Pick<
    ComponentProps<typeof Primitive.Positioner>,
    "side" | "align" | "sideOffset" | "alignOffset" | "collisionPadding" | "alignItemWithTrigger"
  >;
};

function SelectContent({ className, positionerProps, children, ...props }: SelectContentProps) {
  return (
    <Primitive.Portal>
      <Primitive.Positioner
        sideOffset={6}
        alignItemWithTrigger={false}
        {...positionerProps}
        className="z-50"
      >
        <Primitive.Popup
          data-slot="select-content"
          className={cn(
            "max-h-60 min-w-[var(--anchor-width)] overflow-y-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-xl outline-none transition-all duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
            className,
          )}
          {...props}
        >
          <Primitive.List>{children}</Primitive.List>
        </Primitive.Popup>
      </Primitive.Positioner>
    </Primitive.Portal>
  );
}

function SelectItem({ className, children, ...props }: ComponentProps<typeof Primitive.Item>) {
  return (
    <Primitive.Item
      data-slot="select-item"
      className={cn(
        "flex h-9 cursor-pointer items-center justify-between gap-2 rounded-md px-3 text-sm text-foreground outline-none select-none transition-colors duration-150 data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-muted data-selected:bg-primary-subtle data-selected:font-medium data-selected:text-primary",
        className,
      )}
      {...props}
    >
      <Primitive.ItemText className="truncate">{children}</Primitive.ItemText>
      <Primitive.ItemIndicator className="flex shrink-0 text-primary">
        <Check aria-hidden="true" className="size-4" />
      </Primitive.ItemIndicator>
    </Primitive.Item>
  );
}

function SelectGroupLabel({ className, ...props }: ComponentProps<typeof Primitive.GroupLabel>) {
  return (
    <Primitive.GroupLabel
      data-slot="select-group-label"
      className={cn(
        "px-3 py-1.5 text-[11px] font-semibold tracking-[0.05em] text-muted-foreground uppercase",
        className,
      )}
      {...props}
    />
  );
}

function SelectSeparator({ className, ...props }: ComponentProps<typeof Primitive.Separator>) {
  return (
    <Primitive.Separator
      data-slot="select-separator"
      className={cn("my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};
export type { SelectContentProps };

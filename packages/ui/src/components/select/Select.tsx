"use client";

import { Select as Primitive } from "@base-ui/react/select";
import { cn } from "cn";
import { Check, ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";

const Select = Primitive.Root;
const SelectGroup = Primitive.Group;

function SelectValue({
  className,
  ...props
}: Omit<ComponentProps<typeof Primitive.Value>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <Primitive.Value
      data-slot="select-value"
      className={cn("min-w-0 truncate", className)}
      {...props}
    />
  );
}

function SelectTrigger({
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof Primitive.Trigger>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <Primitive.Trigger
      data-slot="select-trigger"
      className={cn(
        "inline-flex h-11 w-full items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-sm text-foreground transition-colors duration-150 outline-none select-none hover:border-border-hover focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-invalid:border-destructive data-invalid:ring-3 data-invalid:ring-destructive/20 data-placeholder:text-muted-foreground dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 dark:data-invalid:border-destructive/50 dark:data-invalid:ring-destructive/40",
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

type SelectContentProps = Omit<ComponentProps<typeof Primitive.Popup>, "className"> & {
  className?: string | undefined;
  positionerProps?:
    | Pick<
        ComponentProps<typeof Primitive.Positioner>,
        | "side"
        | "align"
        | "sideOffset"
        | "alignOffset"
        | "collisionPadding"
        | "alignItemWithTrigger"
      >
    | undefined;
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
            "min-w-[var(--anchor-width)] overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl outline-none transition-all duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
            className,
          )}
          {...props}
        >
          <Primitive.List className="max-h-[min(15rem,var(--available-height))] overflow-y-auto p-1">
            {children}
          </Primitive.List>
        </Primitive.Popup>
      </Primitive.Positioner>
    </Primitive.Portal>
  );
}

function SelectItem({
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof Primitive.Item>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <Primitive.Item
      data-slot="select-item"
      className={cn(
        "flex h-9 cursor-pointer items-center justify-between gap-2 rounded-md px-3 text-sm text-foreground outline-none select-none transition-colors duration-150 data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-muted data-selected:bg-primary-subtle data-selected:font-medium data-selected:text-primary dark:data-selected:text-accent-foreground",
        className,
      )}
      {...props}
    >
      <Primitive.ItemText className="truncate">{children}</Primitive.ItemText>
      <Primitive.ItemIndicator className="flex shrink-0 text-current">
        <Check aria-hidden="true" className="size-4" />
      </Primitive.ItemIndicator>
    </Primitive.Item>
  );
}

function SelectGroupLabel({
  className,
  ...props
}: Omit<ComponentProps<typeof Primitive.GroupLabel>, "className"> & {
  className?: string | undefined;
}) {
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

function SelectSeparator({
  className,
  ...props
}: Omit<ComponentProps<typeof Primitive.Separator>, "className"> & {
  className?: string | undefined;
}) {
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

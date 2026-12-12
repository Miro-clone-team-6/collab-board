"use client";

import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { type ComponentProps, createContext, useContext } from "react";

const toggleGroupVariants = cva("inline-flex items-center", {
  variants: {
    variant: {
      default: "gap-1",
      segmented: "gap-1 rounded-lg bg-muted p-1",
      outline: "gap-0.5 rounded-lg border bg-card p-0.5",
    },
  },
  defaultVariants: {
    variant: "segmented",
  },
});

const toggleGroupItemVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap text-muted-foreground outline-none select-none transition-all duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "hover:bg-muted data-pressed:bg-accent data-pressed:text-accent-foreground",
        segmented: "data-pressed:bg-card data-pressed:text-foreground data-pressed:shadow-sm",
        outline: "hover:bg-muted/60 data-pressed:bg-accent data-pressed:text-accent-foreground",
      },
      size: {
        sm: "h-7 px-2.5 text-xs",
        default: "h-8 px-3 text-sm",
        icon: "size-8 p-0",
      },
    },
    defaultVariants: {
      variant: "segmented",
      size: "default",
    },
  },
);

type ToggleGroupVariant = NonNullable<VariantProps<typeof toggleGroupVariants>["variant"]>;
type ToggleGroupSize = NonNullable<VariantProps<typeof toggleGroupItemVariants>["size"]>;

const ToggleGroupContext = createContext<{
  variant: ToggleGroupVariant;
  size: ToggleGroupSize;
}>({
  variant: "segmented",
  size: "default",
});

type ToggleGroupProps<Value extends string = string> = Omit<
  ComponentProps<typeof ToggleGroupPrimitive<Value>>,
  "className"
> &
  VariantProps<typeof toggleGroupVariants> & {
    size?: ToggleGroupSize | undefined;
    className?: string | undefined;
  };

function ToggleGroup<Value extends string = string>({
  className,
  variant = "segmented",
  size = "default",
  children,
  ...props
}: ToggleGroupProps<Value>) {
  const resolvedVariant: ToggleGroupVariant = variant ?? "segmented";

  return (
    <ToggleGroupContext.Provider value={{ variant: resolvedVariant, size }}>
      <ToggleGroupPrimitive
        data-slot="toggle-group"
        data-variant={resolvedVariant}
        className={cn(toggleGroupVariants({ variant: resolvedVariant }), className)}
        {...props}
      >
        {children}
      </ToggleGroupPrimitive>
    </ToggleGroupContext.Provider>
  );
}

type ToggleGroupItemProps<Value extends string = string> = Omit<
  ComponentProps<typeof TogglePrimitive<Value>>,
  "className"
> & {
  size?: ToggleGroupSize | undefined;
  className?: string | undefined;
};

function ToggleGroupItem<Value extends string = string>({
  className,
  size,
  ...props
}: ToggleGroupItemProps<Value>) {
  const context = useContext(ToggleGroupContext);

  return (
    <TogglePrimitive
      data-slot="toggle-group-item"
      className={cn(
        toggleGroupItemVariants({
          variant: context.variant,
          size: size ?? context.size,
        }),
        className,
      )}
      {...props}
    />
  );
}

export { ToggleGroup, ToggleGroupItem, toggleGroupItemVariants, toggleGroupVariants };
export type { ToggleGroupItemProps, ToggleGroupProps, ToggleGroupSize, ToggleGroupVariant };

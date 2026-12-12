import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps, ElementType } from "react";

import { typographyVariants } from "../typography/Typography";

const emptyStateVariants = cva("flex flex-col items-center justify-center text-center", {
  variants: {
    size: {
      sm: "gap-3 px-4 py-8",
      default: "gap-4 px-6 py-12",
      lg: "gap-5 px-8 py-16",
    },
    surface: {
      plain: "",
      card: "rounded-xl border border-dashed bg-card",
    },
  },
  defaultVariants: {
    size: "default",
    surface: "plain",
  },
});

type EmptyStateProps = ComponentProps<"div"> & VariantProps<typeof emptyStateVariants>;

function EmptyState({ className, size, surface, ...props }: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(emptyStateVariants({ size, surface }), className)}
      {...props}
    />
  );
}

function EmptyStateIcon({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-state-icon"
      className={cn(
        "flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground [&_svg]:size-6",
        className,
      )}
      {...props}
    />
  );
}

type EmptyStateTitleTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "div";

type EmptyStateTitleProps<T extends EmptyStateTitleTag = "h3"> = {
  as?: T | undefined;
} & Omit<ComponentProps<T>, "as">;

function EmptyStateTitle<T extends EmptyStateTitleTag = "h3">({
  as,
  className,
  ...props
}: EmptyStateTitleProps<T>) {
  const Tag = (as ?? "h3") as ElementType;

  return (
    <Tag
      data-slot="empty-state-title"
      className={cn(typographyVariants({ variant: "h3" }), "text-foreground", className)}
      {...props}
    />
  );
}

function EmptyStateDescription({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      data-slot="empty-state-description"
      className={cn(
        typographyVariants({ variant: "body" }),
        "max-w-sm text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function EmptyStateActions({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-state-actions"
      className={cn("mt-1 flex flex-wrap items-center justify-center gap-2", className)}
      {...props}
    />
  );
}

export {
  EmptyState,
  EmptyStateActions,
  EmptyStateDescription,
  EmptyStateIcon,
  EmptyStateTitle,
  emptyStateVariants,
};
export type { EmptyStateProps };

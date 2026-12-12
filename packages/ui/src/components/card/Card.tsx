import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps, ElementType } from "react";

import { typographyVariants } from "../typography/Typography";

const cardVariants = cva(
  "flex flex-col rounded-xl border bg-card text-card-foreground shadow-sm transition-all duration-150",
  {
    variants: {
      interactive: {
        true: "hover:border-border-hover hover:shadow-md",
        false: "",
      },
      selected: {
        true: "border-primary bg-primary-subtle ring-1 ring-primary",
        false: "",
      },
      disabled: {
        true: "pointer-events-none opacity-60",
        false: "",
      },
      tone: {
        default: "",
        danger: "border-destructive/25 bg-destructive-subtle/40",
      },
    },
    defaultVariants: {
      interactive: false,
      selected: false,
      disabled: false,
      tone: "default",
    },
  },
);

type CardProps = ComponentProps<"div"> & VariantProps<typeof cardVariants>;

function Card({ className, interactive, selected, disabled, tone, ...props }: CardProps) {
  return (
    <div
      data-slot="card"
      data-selected={selected ? "true" : undefined}
      data-disabled={disabled ? "true" : undefined}
      data-tone={tone}
      inert={disabled || undefined}
      className={cn(cardVariants({ interactive, selected, disabled, tone }), className)}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn("flex flex-col gap-1.5 p-5", className)}
      {...props}
    />
  );
}

type CardTitleTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "div";

type CardTitleProps<T extends CardTitleTag = "h3"> = {
  as?: T | undefined;
} & Omit<ComponentProps<T>, "as">;

function CardTitle<T extends CardTitleTag = "h3">({ as, className, ...props }: CardTitleProps<T>) {
  const Tag = (as ?? "h3") as ElementType;

  return (
    <Tag
      data-slot="card-title"
      className={cn(typographyVariants({ variant: "h3" }), "text-foreground", className)}
      {...props}
    />
  );
}

function CardDescription({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      data-slot="card-description"
      className={cn(typographyVariants({ variant: "body" }), "text-muted-foreground", className)}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("px-5 pb-5", className)} {...props} />;
}

function CardFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("flex items-center gap-3 border-t px-5 py-4", className)}
      {...props}
    />
  );
}

export { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, cardVariants };
export type { CardProps };

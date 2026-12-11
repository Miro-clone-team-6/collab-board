import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";

const typographyVariants = cva("text-foreground", {
  variants: {
    variant: {
      display: "font-heading text-5xl font-bold leading-[1.1] tracking-tight sm:text-6xl",
      h1: "font-heading text-[1.75rem] font-bold leading-[1.2] tracking-tight sm:text-[2rem]",
      h2: "font-heading text-[1.375rem] font-bold leading-[1.25] tracking-tight sm:text-2xl",
      h3: "font-heading text-lg font-semibold leading-[1.3] sm:text-xl",
      body: "font-sans text-sm font-normal leading-normal",
      "body-medium": "font-sans text-sm font-medium leading-normal",
      caption: "font-sans text-xs font-normal leading-[1.4]",
      label: "font-sans text-[0.8125rem] font-medium leading-none",
      "section-label":
        "font-sans text-[0.6875rem] font-semibold leading-none tracking-[0.05em] uppercase",
      mono: "font-mono text-sm font-medium leading-[1.4]",
    },
  },
  defaultVariants: {
    variant: "body",
  },
});

const VARIANT_TAG_MAP = {
  display: "h1",
  h1: "h1",
  h2: "h2",
  h3: "h3",
  body: "p",
  "body-medium": "p",
  caption: "p",
  label: "span",
  "section-label": "span",
  mono: "code",
} as const;

type TypographyVariant = NonNullable<VariantProps<typeof typographyVariants>["variant"]>;

type TypographyProps<T extends ElementType = "p"> = {
  as?: T | undefined;
  variant?: TypographyVariant | undefined;
  children?: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "variant" | "children">;

function Typography<T extends ElementType = "p">({
  as,
  variant = "body",
  className,
  ...props
}: TypographyProps<T>) {
  const Tag = (as ?? VARIANT_TAG_MAP[variant]) as ElementType;

  return (
    <Tag
      data-slot="typography"
      data-variant={variant}
      className={cn(typographyVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Typography, typographyVariants };
export type { TypographyProps, TypographyVariant };

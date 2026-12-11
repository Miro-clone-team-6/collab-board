import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentPropsWithoutRef } from "react";

// The length hint keeps cn from treating custom size tokens as text colors.
const sectionMetrics =
  "text-(length:--text-ui-section) leading-(--text-ui-section--line-height) tracking-(--text-ui-section--letter-spacing)";
const panelMetrics =
  "text-(length:--text-ui-panel) leading-(--text-ui-panel--line-height) tracking-(--text-ui-panel--letter-spacing)";
const bodyMetrics =
  "text-(length:--text-ui-body) leading-(--text-ui-body--line-height) tracking-(--text-ui-body--letter-spacing)";

const typographyVariants = cva("", {
  variants: {
    variant: {
      "page-large":
        "font-ui-heading text-(length:--text-ui-page-large) leading-(--text-ui-page-large--line-height) font-bold tracking-(--text-ui-page-large--letter-spacing)",
      page: "font-ui-heading text-(length:--text-ui-page) leading-(--text-ui-page--line-height) font-bold tracking-(--text-ui-page--letter-spacing)",
      section: [sectionMetrics, "font-ui-heading font-semibold"],
      "section-strong": [sectionMetrics, "font-ui-heading font-bold"],
      panel: [panelMetrics, "font-ui-heading font-bold"],
      toolbar: [panelMetrics, "font-ui-body font-normal"],
      card: "font-ui-body text-(length:--text-ui-card) leading-(--text-ui-card--line-height) font-semibold tracking-(--text-ui-card--letter-spacing)",
      label: [bodyMetrics, "font-ui-body font-semibold"],
      body: [bodyMetrics, "font-ui-body font-normal"],
      caption:
        "font-ui-body text-(length:--text-ui-caption) leading-(--text-ui-caption--line-height) font-normal tracking-(--text-ui-caption--letter-spacing)",
    },
  },
});

type TypographyTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "p" | "span";
export type TypographyVariant = NonNullable<VariantProps<typeof typographyVariants>["variant"]>;
export type TypographyProps = ComponentPropsWithoutRef<TypographyTag> & {
  as?: TypographyTag;
  variant?: TypographyVariant;
};

export function Typography({
  as: Tag = "p",
  variant = "body",
  className,
  ...props
}: TypographyProps) {
  return <Tag className={cn(typographyVariants({ variant }), className)} {...props} />;
}

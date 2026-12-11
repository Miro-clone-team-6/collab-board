import { cn } from "cn";
import type { ComponentProps } from "react";

export function PromoCard({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="promo-card"
      className={cn("rounded-xl bg-generation-subtle px-3 py-3 text-sm text-foreground", className)}
      {...props}
    />
  );
}

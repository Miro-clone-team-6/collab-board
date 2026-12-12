import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { X } from "lucide-react";
import type { ComponentProps } from "react";

const badgeVariants = cva(
  "inline-flex h-[22px] w-fit shrink-0 items-center justify-center gap-1 rounded-full border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground dark:bg-primary-active",
        secondary: "bg-secondary text-secondary-foreground",
        outline: "border-border text-foreground",
        primary: "bg-primary-subtle text-accent-foreground",
        success: "bg-success-subtle text-success-subtle-foreground",
        warning: "bg-warning-subtle text-warning-subtle-foreground",
        destructive: "bg-destructive-subtle text-destructive-subtle-foreground",
        generation: "bg-generation-subtle text-generation dark:text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

type BadgeProps = ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & {
    dot?: boolean | undefined;
    onRemove?: (() => void) | undefined;
    removeLabel?: string | undefined;
  };

function Badge({
  className,
  variant = "default",
  dot = false,
  onRemove,
  removeLabel = "Удалить",
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), onRemove && "pr-1", className)}
      {...props}
    >
      {dot ? <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-current" /> : null}
      {children}
      {onRemove ? (
        <button
          type="button"
          aria-label={removeLabel}
          onClick={(event) => {
            event.stopPropagation();
            onRemove();
          }}
          className="inline-flex size-4 shrink-0 items-center justify-center rounded-full transition-colors outline-none hover:bg-current/15 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X aria-hidden="true" className="size-3" />
        </button>
      ) : null}
    </span>
  );
}

export { Badge, badgeVariants };
export type { BadgeProps };

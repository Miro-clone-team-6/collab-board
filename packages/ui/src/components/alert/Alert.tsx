import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { typographyVariants } from "../typography/Typography";

const alertVariants = cva("flex items-start gap-3 rounded-xl border px-4 py-3", {
  variants: {
    variant: {
      default: "border-border bg-card text-foreground",
      info: "border-primary/20 bg-primary-subtle text-foreground",
      success: "border-success/25 bg-success-subtle text-success-subtle-foreground",
      warning: "border-warning/30 bg-warning-subtle text-warning-subtle-foreground",
      destructive: "border-destructive/25 bg-destructive-subtle text-destructive-subtle-foreground",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

const alertIconMap = {
  default: { icon: Info, className: "text-muted-foreground" },
  info: { icon: Info, className: "text-primary" },
  success: { icon: CheckCircle2, className: "text-success" },
  warning: { icon: AlertTriangle, className: "text-warning" },
  destructive: { icon: XCircle, className: "text-destructive" },
} as const;

type AlertVariant = NonNullable<VariantProps<typeof alertVariants>["variant"]>;

type AlertProps = ComponentProps<"div"> &
  VariantProps<typeof alertVariants> & {
    icon?: ReactNode | false | undefined;
    action?: ReactNode | undefined;
    onDismiss?: (() => void) | undefined;
    dismissLabel?: string | undefined;
  };

function Alert({
  className,
  variant = "default",
  icon,
  action,
  onDismiss,
  dismissLabel = "Закрыть",
  children,
  ...props
}: AlertProps) {
  const resolvedVariant: AlertVariant = variant ?? "default";
  const DefaultIcon = alertIconMap[resolvedVariant].icon;
  const role =
    resolvedVariant === "destructive" || resolvedVariant === "warning" ? "alert" : "status";

  return (
    <div
      role={role}
      data-slot="alert"
      data-variant={resolvedVariant}
      className={cn(alertVariants({ variant: resolvedVariant }), className)}
      {...props}
    >
      {icon !== false ? (
        <span
          aria-hidden="true"
          className={cn("mt-0.5 shrink-0 [&_svg]:size-4", alertIconMap[resolvedVariant].className)}
        >
          {icon ?? <DefaultIcon />}
        </span>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">{children}</div>
      {action ? <div className="flex shrink-0 items-center gap-2 self-center">{action}</div> : null}
      {onDismiss ? (
        <button
          type="button"
          aria-label={dismissLabel}
          onClick={onDismiss}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-current/70 outline-none transition-colors hover:bg-foreground/10 hover:text-current focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <X aria-hidden="true" className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}

function AlertTitle({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      data-slot="alert-title"
      className={cn(typographyVariants({ variant: "body-medium" }), className)}
      {...props}
    />
  );
}

function AlertDescription({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      data-slot="alert-description"
      className={cn(typographyVariants({ variant: "body" }), "opacity-90", className)}
      {...props}
    />
  );
}

export { Alert, AlertDescription, AlertTitle, alertVariants };
export type { AlertProps, AlertVariant };

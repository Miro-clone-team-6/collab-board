import { cardVariants, Typography } from "@packages/ui/components";
import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

function SettingsCard({
  className,
  tone = "default",
  ...props
}: ComponentProps<"section"> & {
  tone?: "default" | "danger";
}) {
  return (
    <section
      data-slot="settings-card"
      data-tone={tone}
      className={cn(cardVariants({ tone }), "gap-5 p-5 shadow-none", className)}
      {...props}
    />
  );
}

function SettingsCardHeader({
  title,
  description,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="settings-card-header"
      className={cn("flex items-start justify-between gap-4", className)}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <Typography as="h2" variant="h3">
          {title}
        </Typography>
        {description ? (
          <Typography variant="body" className="text-muted-foreground">
            {description}
          </Typography>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function SettingsCardFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="settings-card-footer"
      className={cn("flex items-center gap-3", className)}
      {...props}
    />
  );
}

export { SettingsCard, SettingsCardFooter, SettingsCardHeader };

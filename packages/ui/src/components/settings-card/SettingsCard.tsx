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
      className={cn(
        "flex flex-col gap-5 rounded-xl border bg-card p-5 text-card-foreground",
        tone === "danger" && "border-destructive/25 bg-destructive/10",
        className,
      )}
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
        <h2 className="text-base font-semibold">{title}</h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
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

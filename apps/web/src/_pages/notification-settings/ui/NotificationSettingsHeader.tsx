import { Badge, Typography } from "@packages/ui/components";

export function NotificationSettingsHeader() {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-col gap-1">
        <Typography as="h1" variant="page">
          Notification Preferences
        </Typography>
        <p className="max-w-xl text-sm leading-6 text-muted-foreground">
          Choose how and when you want to receive updates about your boards and team activity.
        </p>
      </div>
      <Badge
        variant="secondary"
        className="h-auto gap-2 bg-accent px-3 py-2 text-muted-foreground whitespace-normal sm:w-48"
      >
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-success" />
        Real-time WebSocket Sync
      </Badge>
    </header>
  );
}

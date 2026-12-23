import { Button } from "@packages/ui/components";
import { BadgeCheck, Check } from "lucide-react";
import type { NotificationPreferencesFooterProps } from "../model/types/notification-preferences";

export function NotificationPreferencesFooter({
  onSave,
  onDiscard,
  message,
}: NotificationPreferencesFooterProps) {
  return (
    <footer className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <BadgeCheck aria-hidden="true" className="size-4 shrink-0 text-success" />
        <output>{message}</output>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-3">
        <Button variant="ghost" onClick={onDiscard}>
          Discard
        </Button>
        <Button onClick={onSave}>
          <Check aria-hidden="true" />
          Save Preferences
        </Button>
      </div>
    </footer>
  );
}

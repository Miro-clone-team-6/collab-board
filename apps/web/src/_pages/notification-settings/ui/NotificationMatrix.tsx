import { Button, Checkbox, Typography } from "@packages/ui/components";
import { cn } from "cn";
import { ListChecks } from "lucide-react";
import {
  DEFAULT_CHANNEL_PREFERENCES,
  MATRIX_CHANNELS,
  NOTIFICATION_EVENTS,
} from "../model/constants/notification-matrix";
import type { NotificationMatrixProps } from "../model/types/notification-matrix";

export function NotificationMatrix({ preferences, onChange }: NotificationMatrixProps) {
  function selectAll() {
    onChange(
      Object.fromEntries(
        NOTIFICATION_EVENTS.map(({ id }) => [id, { ...DEFAULT_CHANNEL_PREFERENCES }]),
      ),
    );
  }

  return (
    <section
      aria-labelledby="notification-matrix-heading"
      className="overflow-hidden rounded-xl bg-card shadow-sm"
    >
      <header className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
            <ListChecks aria-hidden="true" className="size-4" />
          </span>
          <div>
            <Typography as="h2" variant="section" id="notification-matrix-heading">
              Notification Matrix
            </Typography>
            <p className="text-xs text-muted-foreground">
              Fine-tune individual events delivered per channel
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="xs" className="text-primary" onClick={selectAll}>
            Select All
          </Button>
          <span aria-hidden="true" className="text-muted-foreground">
            ·
          </span>
          <Button
            variant="ghost"
            size="xs"
            className="text-muted-foreground"
            onClick={() => onChange({})}
          >
            Reset
          </Button>
        </div>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full min-w-xl border-collapse text-left">
          <caption className="sr-only">Notification event preferences by delivery channel</caption>
          <thead className="bg-accent/60 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
            <tr>
              <th scope="col" className="px-6 py-4">
                Event Trigger
              </th>
              {MATRIX_CHANNELS.map(({ id, label }) => (
                <th key={id} scope="col" className="w-24 px-4 py-4 text-center">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {NOTIFICATION_EVENTS.map(({ id, label, description, color, defaults }) => {
              const selected = preferences[id] ?? defaults;

              return (
                <tr key={id} className="even:bg-muted/20">
                  <th scope="row" className="px-6 py-3 font-normal">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={cn("size-2 shrink-0 rounded-full", color)}
                      />
                      <div>
                        <span className="text-sm font-medium">{label}</span>
                        <p className="text-xs leading-5 text-muted-foreground">{description}</p>
                      </div>
                    </div>
                  </th>
                  {MATRIX_CHANNELS.map(({ id: channelId, label: channelLabel }) => (
                    <td key={channelId} className="px-4 py-3">
                      <Checkbox
                        className="mx-auto"
                        aria-label={`${channelLabel}: ${label}`}
                        checked={selected[channelId]}
                        onCheckedChange={(checked) =>
                          onChange({
                            ...preferences,
                            [id]: { ...selected, [channelId]: checked },
                          })
                        }
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

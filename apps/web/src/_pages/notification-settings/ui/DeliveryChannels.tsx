import { Badge, Button, Switch, Typography } from "@packages/ui/components";
import { LockKeyhole, SlidersHorizontal, Unplug } from "lucide-react";
import { DELIVERY_CHANNELS, TELEGRAM_PREVIEW } from "../model/constants/delivery-channels";
import type { DeliveryChannelsProps } from "../model/types/notification-preferences";
import { TelegramConnectionPanel } from "./TelegramConnectionPanel";

export function DeliveryChannels({ emailEnabled, onEmailEnabledChange }: DeliveryChannelsProps) {
  return (
    <section
      aria-labelledby="delivery-channels-heading"
      className="rounded-xl bg-card p-4 shadow-sm sm:p-6"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Typography
          as="h2"
          variant="section"
          id="delivery-channels-heading"
          className="flex items-center gap-2"
        >
          <span className="flex size-7 items-center justify-center rounded-lg bg-accent text-primary">
            <SlidersHorizontal aria-hidden="true" className="size-4" />
          </span>
          Delivery Channels
        </Typography>
        <span className="text-xs text-muted-foreground">
          {DELIVERY_CHANNELS.length} Channels Configured
        </span>
      </div>
      <div className="flex flex-col gap-4">
        {DELIVERY_CHANNELS.map(({ id, label, description, icon: Icon, required }) => (
          <div key={id} className="rounded-xl bg-muted/50 p-4">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                <Icon aria-hidden="true" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    id={`${id}-channel-label`}
                    htmlFor={`${id}-channel`}
                    className="text-sm font-semibold"
                  >
                    {label}
                  </label>
                  {id === "telegram" ? (
                    <Badge className="gap-1.5 bg-success/15 text-foreground">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
                      Connected as {TELEGRAM_PREVIEW.username}
                    </Badge>
                  ) : null}
                  {required ? (
                    <Badge
                      variant="secondary"
                      className="rounded-sm bg-accent text-muted-foreground"
                    >
                      <LockKeyhole aria-hidden="true" />
                      System Required
                    </Badge>
                  ) : null}
                </div>
                <p
                  id={`${id}-channel-description`}
                  className="mt-0.5 text-xs leading-5 text-muted-foreground"
                >
                  {description}
                </p>
              </div>
              {id === "telegram" ? (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled
                  className="text-destructive disabled:opacity-100"
                >
                  <Unplug aria-hidden="true" />
                  Disconnect
                </Button>
              ) : (
                <Switch
                  id={`${id}-channel`}
                  aria-labelledby={`${id}-channel-label`}
                  aria-describedby={`${id}-channel-description`}
                  checked={required || emailEnabled}
                  onCheckedChange={onEmailEnabledChange}
                  disabled={required}
                />
              )}
            </div>
            {id === "telegram" ? <TelegramConnectionPanel /> : null}
          </div>
        ))}
      </div>
    </section>
  );
}

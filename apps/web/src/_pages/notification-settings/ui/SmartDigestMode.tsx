import { Switch } from "@packages/ui/components";
import { Brain } from "lucide-react";
import type { SmartDigestModeProps } from "../model/types/notification-preferences";

export function SmartDigestMode({ checked, onCheckedChange }: SmartDigestModeProps) {
  return (
    <section
      aria-labelledby="smart-digest-label"
      className="flex items-center gap-3 rounded-xl bg-card p-5 shadow-sm"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-generation text-generation-foreground">
        <Brain aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold">
          <label id="smart-digest-label" htmlFor="smart-digest">
            Smart Digest Mode
          </label>
        </h2>
        <p id="smart-digest-description" className="text-xs leading-5 text-muted-foreground">
          CollabBoard AI bundles rapid-fire notifications within 10-minute bursts into a single
          readable summary
        </p>
      </div>
      <Switch
        id="smart-digest"
        aria-labelledby="smart-digest-label"
        aria-describedby="smart-digest-description"
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="data-checked:bg-generation"
      />
    </section>
  );
}

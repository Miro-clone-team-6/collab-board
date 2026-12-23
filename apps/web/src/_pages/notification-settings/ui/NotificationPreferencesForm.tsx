"use client";

import { useState } from "react";
import { DEFAULT_NOTIFICATION_PREFERENCES } from "../model/constants/notification-preferences";
import type { NotificationPreferences } from "../model/types/notification-preferences";
import { DeliveryChannels } from "./DeliveryChannels";
import { NotificationMatrix } from "./NotificationMatrix";
import { NotificationPreferencesFooter } from "./NotificationPreferencesFooter";
import { SmartDigestMode } from "./SmartDigestMode";

export function NotificationPreferencesForm() {
  const [preferences, setPreferences] = useState(DEFAULT_NOTIFICATION_PREFERENCES);
  const [savedPreferences, setSavedPreferences] = useState(DEFAULT_NOTIFICATION_PREFERENCES);
  const [message, setMessage] = useState(
    "Preferences apply to this page session. Cross-device sync is not connected.",
  );

  function updatePreferences(changes: Partial<NotificationPreferences>) {
    setPreferences((previous) => ({ ...previous, ...changes }));
    setMessage("Unsaved changes. Save to keep them for this page session.");
  }

  function savePreferences() {
    setSavedPreferences(preferences);
    setMessage("Preferences saved for this page session.");
  }

  function discardChanges() {
    setPreferences(savedPreferences);
    setMessage("Changes discarded. Previously saved preferences restored.");
  }

  return (
    <div className="flex flex-col gap-6">
      <DeliveryChannels
        emailEnabled={preferences.emailEnabled}
        onEmailEnabledChange={(emailEnabled) => updatePreferences({ emailEnabled })}
      />
      <NotificationMatrix
        preferences={preferences.matrix}
        onChange={(matrix) => updatePreferences({ matrix })}
      />
      <SmartDigestMode
        checked={preferences.digestEnabled}
        onCheckedChange={(digestEnabled) => updatePreferences({ digestEnabled })}
      />
      <NotificationPreferencesFooter
        onSave={savePreferences}
        onDiscard={discardChanges}
        message={message}
      />
    </div>
  );
}

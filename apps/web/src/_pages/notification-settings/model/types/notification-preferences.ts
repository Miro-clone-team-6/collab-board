import type { NotificationMatrixPreferences } from "./notification-matrix";

export type NotificationPreferences = {
  emailEnabled: boolean;
  digestEnabled: boolean;
  matrix: NotificationMatrixPreferences;
};

export type DeliveryChannelsProps = {
  emailEnabled: boolean;
  onEmailEnabledChange: (checked: boolean) => void;
};

export type SmartDigestModeProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

export type NotificationPreferencesFooterProps = {
  onSave: () => void;
  onDiscard: () => void;
  message: string;
};

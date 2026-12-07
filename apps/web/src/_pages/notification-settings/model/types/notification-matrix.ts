import type { MATRIX_CHANNELS, NOTIFICATION_EVENTS } from "../constants/notification-matrix";

export type NotificationChannelId = (typeof MATRIX_CHANNELS)[number]["id"];
export type NotificationEventId = (typeof NOTIFICATION_EVENTS)[number]["id"];
export type ChannelPreferences = Record<NotificationChannelId, boolean>;
export type NotificationMatrixPreferences = Partial<
  Record<NotificationEventId, ChannelPreferences>
>;

export type NotificationMatrixProps = {
  preferences: NotificationMatrixPreferences;
  onChange: (preferences: NotificationMatrixPreferences) => void;
};

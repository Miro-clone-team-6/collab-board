import { BellRing, Mail, Send } from "lucide-react";

export const DELIVERY_CHANNELS = [
  {
    id: "email",
    label: "Email Notifications",
    description: "Receive daily digests, board activity, and critical security notices via email",
    icon: Mail,
    required: false,
  },
  {
    id: "telegram",
    label: "Telegram Notifications",
    description: "Receive instant alerts and comment replies directly in Telegram",
    icon: Send,
    required: false,
  },
  {
    id: "in-app",
    label: "In-App Notifications",
    description: "Show real-time alerts in notification center dropdown and board breadcrumbs",
    icon: BellRing,
    required: true,
  },
] as const;

// Design placeholders until Telegram pairing is implemented.
export const TELEGRAM_PREVIEW = {
  username: "@johndoe",
  botUsername: "@BoardFlowBot",
  verificationCode: "ABC-XYZ",
};

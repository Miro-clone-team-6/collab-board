import { Bell, Network, ShieldCheck, UserRound } from "lucide-react";

export const NAVIGATION_ITEMS = [
  { id: "profile", label: "Profile & Account", icon: UserRound, href: "/settings" },
  { id: "notifications", label: "Notifications", icon: Bell, href: "/settings/notifications" },
  { id: "integrations", label: "Integrations", icon: Network, href: null },
  { id: "security", label: "Security & Access", icon: ShieldCheck, href: null },
] as const;

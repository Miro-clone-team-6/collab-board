import { Bell, Network, ShieldCheck, UserRound } from "lucide-react";

export const NAVIGATION_ITEMS = [
  { id: "profile", label: "Profile & Account", icon: UserRound },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "integrations", label: "Integrations", icon: Network },
  { id: "security", label: "Security & Access", icon: ShieldCheck },
] as const;

import type { BreadcrumbItem } from "@packages/ui/components";
import type { Route } from "next";

export const BREADCRUMB_ITEMS = [
  { id: "settings", label: "Workspace Settings", href: "/settings" },
  { id: "delivery", label: "Alert Delivery", href: "/settings/notifications" },
] as const satisfies BreadcrumbItem<Route>[];

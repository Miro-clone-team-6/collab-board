import type { ComponentProps, ReactNode } from "react";

export type BreadcrumbItem<Href extends string = string> = {
  id: string;
  label: string;
  href: Href;
};

export type BreadcrumbProps<Href extends string = string> = ComponentProps<"nav"> & {
  items: BreadcrumbItem<Href>[];
  renderLink?: (props: { href: Href; children: ReactNode; className: string }) => ReactNode;
};

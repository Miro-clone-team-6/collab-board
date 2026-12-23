import type { Meta, StoryObj } from "@storybook/react-vite";

import { Breadcrumb } from "./Breadcrumb";

const meta = {
  title: "UI/Breadcrumb",
  component: Breadcrumb,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Breadcrumb>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NotificationSettings: Story = {
  args: {
    className: "text-[10px] font-semibold tracking-wider uppercase",
    items: [
      { id: "settings", label: "Workspace Settings", href: "#settings" },
      { id: "delivery", label: "Alert Delivery", href: "#delivery" },
    ],
  },
};

export const WithLinks: Story = {
  args: {
    items: [
      { id: "home", label: "Home", href: "#home" },
      { id: "settings", label: "Settings", href: "#settings" },
      { id: "security", label: "Security & Access", href: "#security" },
    ],
  },
};

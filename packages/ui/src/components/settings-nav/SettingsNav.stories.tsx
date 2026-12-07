import type { Meta, StoryObj } from "@storybook/react-vite";

import { NAVIGATION_ITEMS } from "./constants/navigation-items";
import { SettingsNav, SettingsNavItem } from "./SettingsNav";

const meta = {
  title: "UI/SettingsNav",
  component: SettingsNav,
  parameters: { layout: "centered" },
} satisfies Meta<typeof SettingsNav>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Notifications: Story = {
  render: () => (
    <SettingsNav>
      {NAVIGATION_ITEMS.map(({ id, label, icon: Icon }) => (
        <SettingsNavItem key={id} active={id === "notifications"}>
          <Icon
            aria-hidden="true"
            className={id === "notifications" ? "fill-current" : undefined}
          />
          {label}
        </SettingsNavItem>
      ))}
    </SettingsNav>
  ),
};

export const Narrow: Story = {
  ...Notifications,
  decorators: [
    (Story) => (
      <div className="w-72">
        <Story />
      </div>
    ),
  ],
};

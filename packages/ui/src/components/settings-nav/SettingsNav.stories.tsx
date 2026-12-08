import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bell, Blocks, Palette, Shield, UserRound } from "lucide-react";
import { useState } from "react";

import { Badge } from "../badge/Badge";
import { SettingsNav, SettingsNavItem } from "./SettingsNav";

const items = [
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "account", label: "Account", icon: Shield, badge: "2FA" },
  { id: "notifications", label: "Notifications", icon: Bell, indicator: "warning" },
  { id: "appearance", label: "Appearance", icon: Palette, indicator: "success" },
  { id: "integrations", label: "Integrations", icon: Blocks },
] as const;

const meta = {
  title: "UI/SettingsNav",
  component: SettingsNav,
  parameters: { layout: "centered" },
} satisfies Meta<typeof SettingsNav>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: function NavStory() {
    const [active, setActive] = useState<(typeof items)[number]["id"]>("profile");

    return (
      <SettingsNav aria-label="Settings">
        {items.map((item) => {
          const Icon = item.icon;

          return (
            <SettingsNavItem
              key={item.id}
              active={active === item.id}
              {...("indicator" in item ? { indicator: item.indicator } : {})}
              onClick={() => setActive(item.id)}
            >
              <Icon className="size-4" />
              {item.label}
              {"badge" in item ? (
                <Badge variant="secondary" className="ml-auto">
                  {item.badge}
                </Badge>
              ) : null}
            </SettingsNavItem>
          );
        })}
      </SettingsNav>
    );
  },
};

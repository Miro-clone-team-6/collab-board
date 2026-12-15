import type { Meta, StoryObj } from "@storybook/react-vite";

import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup, AvatarGroupCount } from "./Avatar";

const meta = {
  title: "UI/Avatar",
  component: Avatar,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Avatar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Fallback: Story = {
  render: () => (
    <Avatar>
      <AvatarFallback>JD</AvatarFallback>
      <AvatarBadge status="online" />
    </Avatar>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      {(["xs", "sm", "md", "default", "lg", "xl"] as const).map((size) => (
        <Avatar key={size} size={size}>
          <AvatarFallback>JD</AvatarFallback>
          <AvatarBadge status="online" />
        </Avatar>
      ))}
    </div>
  ),
};

export const Group: Story = {
  render: () => (
    <AvatarGroup>
      <Avatar size="md">
        <AvatarFallback>AC</AvatarFallback>
      </Avatar>
      <Avatar size="md">
        <AvatarFallback className="bg-success-subtle text-success-subtle-foreground">
          MR
        </AvatarFallback>
      </Avatar>
      <Avatar size="md">
        <AvatarFallback className="bg-generation-subtle text-generation dark:text-foreground">
          SL
        </AvatarFallback>
      </Avatar>
      <AvatarGroupCount size="md">+3</AvatarGroupCount>
    </AvatarGroup>
  ),
};

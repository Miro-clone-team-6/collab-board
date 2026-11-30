import type { Meta, StoryObj } from "@storybook/react-vite";

import { Avatar, AvatarFallback } from "./Avatar";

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
    </Avatar>
  ),
};

export const Large: Story = {
  render: () => (
    <Avatar size="lg" className="bg-primary text-primary-foreground after:border-transparent">
      <AvatarFallback className="bg-primary text-primary-foreground">A</AvatarFallback>
    </Avatar>
  ),
};

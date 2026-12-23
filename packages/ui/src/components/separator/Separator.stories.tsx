import type { Meta, StoryObj } from "@storybook/react-vite";

import { Separator } from "./Separator";

const meta = {
  title: "UI/Separator",
  component: Separator,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Separator>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Horizontal: Story = {
  render: () => (
    <div className="w-48">
      <Separator />
    </div>
  ),
};

export const Vertical: Story = {
  render: () => (
    <div className="h-12">
      <Separator orientation="vertical" />
    </div>
  ),
};

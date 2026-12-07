import type { Meta, StoryObj } from "@storybook/react-vite";

import { Switch } from "./Switch";

const meta = {
  title: "UI/Switch",
  component: Switch,
  parameters: { layout: "centered" },
  args: {
    disabled: false,
    defaultChecked: false,
  },
  argTypes: {
    disabled: { control: "boolean" },
    defaultChecked: { control: "boolean" },
    size: { control: "select", options: ["sm", "default"] },
  },
} satisfies Meta<typeof Switch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Off: Story = {};

export const On: Story = {
  args: { defaultChecked: true },
};

export const States: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Switch aria-label="Off" />
      <Switch defaultChecked aria-label="On" />
      <Switch disabled aria-label="Off disabled" />
      <Switch defaultChecked disabled aria-label="On disabled" />
    </div>
  ),
};

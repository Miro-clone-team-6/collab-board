import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";

import { Checkbox } from "./Checkbox";

const meta = {
  title: "UI/Checkbox",
  component: Checkbox,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

function Option({
  label,
  ...props
}: { label: string } & Omit<ComponentProps<typeof Checkbox>, "id">) {
  const id = label.toLowerCase().replaceAll(" ", "-");

  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-50"
    >
      <Checkbox id={id} {...props} />
      {label}
    </label>
  );
}

export const Default: Story = {};

export const States: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Option label="Unchecked" />
      <Option label="Checked" defaultChecked />
      <Option label="Indeterminate" indeterminate />
      <Option label="Disabled" disabled />
      <Option label="Checked disabled" defaultChecked disabled />
    </div>
  ),
};

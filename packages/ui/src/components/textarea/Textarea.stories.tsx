import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Textarea } from "./Textarea";

const meta = {
  title: "UI/Textarea",
  component: Textarea,
  parameters: { layout: "centered" },
  args: {
    placeholder: "A short note about you",
    disabled: false,
  },
} satisfies Meta<typeof Textarea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { className: "w-80" },
};

export const Controlled: Story = {
  render: function ControlledTextarea() {
    const [value, setValue] = useState("Product designer. Obsessed with dense layouts.");

    return (
      <Textarea
        className="w-80"
        maxLength={160}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
    );
  },
};

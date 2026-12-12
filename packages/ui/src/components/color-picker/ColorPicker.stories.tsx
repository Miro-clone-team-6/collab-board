import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { ColorPicker } from "./ColorPicker";

const meta = {
  title: "UI/ColorPicker",
  component: ColorPicker,
  parameters: { layout: "centered" },
} satisfies Meta<typeof ColorPicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => {
    const [color, setColor] = useState("#2563EB");
    return (
      <div className="w-64 rounded-xl border bg-card p-4">
        <ColorPicker label="Цвет заливки" value={color} onValueChange={setColor} />
      </div>
    );
  },
};

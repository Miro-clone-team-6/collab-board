import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { OtpInput } from "./OtpInput";

const meta = {
  title: "UI/OtpInput",
  component: OtpInput,
  parameters: { layout: "centered" },
} satisfies Meta<typeof OtpInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => {
    const [code, setCode] = useState("482");
    return (
      <div className="flex flex-col items-center gap-3">
        <OtpInput value={code} onValueChange={setCode} />
        <p className="text-xs text-muted-foreground">Введено: {code || "пусто"}</p>
      </div>
    );
  },
};

export const Invalid: Story = {
  args: {
    defaultValue: "123456",
    invalid: true,
  },
};

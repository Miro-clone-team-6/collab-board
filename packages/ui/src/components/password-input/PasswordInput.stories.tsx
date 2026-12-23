import type { Meta, StoryObj } from "@storybook/react-vite";
import { Lock } from "lucide-react";
import { useState } from "react";

import { PasswordInput } from "./PasswordInput";

const meta = {
  title: "UI/PasswordInput",
  component: PasswordInput,
  parameters: { layout: "centered" },
} satisfies Meta<typeof PasswordInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    "aria-label": "Password",
    icon: <Lock className="size-4" />,
    className: "w-80",
    placeholder: "At least 8 characters",
  },
};

export const Controlled: Story = {
  render: function ControlledPassword() {
    const [value, setValue] = useState("secret-1");

    return (
      <PasswordInput
        aria-label="Password"
        className="w-80"
        icon={<Lock className="size-4" />}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
    );
  },
};

import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Input } from "../input/Input";
import { Field } from "./Field";

const meta = {
  title: "UI/Field",
  component: Field,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Field>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    label: "Full name",
    htmlFor: "full-name",
    action: "Required",
    hint: "Shown on cursors and sticky notes.",
    children: <Input id="full-name" defaultValue="John Doe" className="h-10 w-80" />,
  },
};

export const Controlled: Story = {
  args: {
    label: "Display name",
    children: null,
  },
  render: function ControlledField() {
    const [value, setValue] = useState("John D.");

    return (
      <Field label="Display name" htmlFor="display-name" className="w-80">
        <Input
          id="display-name"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="h-10"
        />
      </Field>
    );
  },
};

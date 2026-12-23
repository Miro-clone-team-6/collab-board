import type { Meta, StoryObj } from "@storybook/react-vite";

import { Radio, RadioGroup } from "./Radio";

const meta = {
  title: "UI/Radio",
  component: RadioGroup,
  parameters: { layout: "centered" },
} satisfies Meta<typeof RadioGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

function Option({ value, label, disabled }: { value: string; label: string; disabled?: boolean }) {
  const id = `radio-${value}`;

  return (
    <div
      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${disabled ? "opacity-50" : ""}`}
    >
      <Radio id={id} value={value} disabled={disabled} />
      <label htmlFor={id}>{label}</label>
    </div>
  );
}

export const Group: Story = {
  render: () => (
    <RadioGroup defaultValue="selected" className="flex flex-wrap gap-2">
      <Option value="unchecked" label="Select option" />
      <Option value="selected" label="Selected" />
      <Option value="disabled" label="Disabled" disabled />
    </RadioGroup>
  ),
};

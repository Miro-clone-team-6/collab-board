import type { Meta, StoryObj } from "@storybook/react-vite";
import { Mail, Search, X } from "lucide-react";

import { Button } from "../button/Button";
import { Input } from "./Input";

const meta = {
  title: "UI/Input",
  component: Input,
  parameters: { layout: "centered" },
  args: {
    placeholder: "Search boards, cards, tags...",
    disabled: false,
  },
  argTypes: {
    placeholder: { control: "text" },
    disabled: { control: "boolean" },
  },
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithIcons: Story = {
  render: () => (
    <div className="flex w-80 flex-col gap-3">
      <Input
        startIcon={<Search />}
        placeholder="Search templates, frames..."
        endAction={
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Clear">
            <X />
          </Button>
        }
      />
      <Input startIcon={<Mail />} type="email" placeholder="alex@team.com" />
    </div>
  ),
};

export const Disabled: Story = {
  args: { disabled: true },
};

export const Invalid: Story = {
  args: { "aria-invalid": true, defaultValue: "invalid@team" },
};

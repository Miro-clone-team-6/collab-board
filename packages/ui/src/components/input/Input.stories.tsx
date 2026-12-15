import type { Meta, StoryObj } from "@storybook/react-vite";
import { Mail, Search, X } from "lucide-react";
import { useState } from "react";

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
  render: function WithIconsInput() {
    const [query, setQuery] = useState("Design system");

    return (
      <div className="flex w-80 flex-col gap-3">
        <Input
          startIcon={<Search />}
          aria-label="Search templates"
          placeholder="Search templates, frames..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          endAction={
            query ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Clear"
                onClick={() => setQuery("")}
              >
                <X />
              </Button>
            ) : undefined
          }
        />
        <Input startIcon={<Mail />} type="email" placeholder="alex@team.com" />
      </div>
    );
  },
};

export const Disabled: Story = {
  args: { disabled: true },
};

export const Invalid: Story = {
  args: { "aria-invalid": true, defaultValue: "invalid@team" },
};

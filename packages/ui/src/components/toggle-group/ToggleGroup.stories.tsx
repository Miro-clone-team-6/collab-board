import type { Meta, StoryObj } from "@storybook/react-vite";
import { LayoutGrid, List } from "lucide-react";

import { ToggleGroup, ToggleGroupItem } from "./ToggleGroup";

const meta = {
  title: "UI/ToggleGroup",
  component: ToggleGroup,
  parameters: { layout: "centered" },
} satisfies Meta<typeof ToggleGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Variants: Story = {
  render: () => (
    <div className="flex flex-col items-start gap-4">
      <ToggleGroup defaultValue={["2x"]} variant="segmented">
        <ToggleGroupItem value="1x">1x</ToggleGroupItem>
        <ToggleGroupItem value="2x">2x (Оптимально)</ToggleGroupItem>
        <ToggleGroupItem value="3x">3x (Ультра)</ToggleGroupItem>
      </ToggleGroup>

      <ToggleGroup defaultValue={["grid"]} variant="outline" size="icon">
        <ToggleGroupItem value="grid" aria-label="Сетка">
          <LayoutGrid aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="list" aria-label="Список">
          <List aria-hidden="true" />
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  ),
};

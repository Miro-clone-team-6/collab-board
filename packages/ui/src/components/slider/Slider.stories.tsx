import type { Meta, StoryObj } from "@storybook/react-vite";

import { Slider } from "./Slider";

const meta = {
  title: "UI/Slider",
  component: Slider,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Slider>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="flex w-72 flex-col gap-6">
      <Slider
        defaultValue={100}
        min={0}
        max={100}
        label="Прозрачность"
        showValue
        formatValue={(v) => `${v}%`}
      />
      <Slider
        defaultValue={2}
        min={1}
        max={8}
        step={1}
        label="Толщина обводки"
        showValue
        formatValue={(v) => `${v}px`}
      />
      <Slider
        defaultValue={[20, 80]}
        min={0}
        max={100}
        label="Диапазон масштаба"
        showValue
        formatValue={(v) => `${v}%`}
        getAriaLabel={(index) => (index === 0 ? "Минимальный масштаб" : "Максимальный масштаб")}
      />
    </div>
  ),
};

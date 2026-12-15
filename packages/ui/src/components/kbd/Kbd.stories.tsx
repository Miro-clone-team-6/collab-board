import type { Meta, StoryObj } from "@storybook/react-vite";

import { Kbd, KbdGroup } from "./Kbd";

const meta = {
  title: "UI/Kbd",
  component: Kbd,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Kbd>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Shortcuts: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-8 text-sm">
        <span className="text-muted-foreground">Быстрый поиск</span>
        <KbdGroup>
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </div>
      <div className="flex items-center justify-between gap-8 text-sm">
        <span className="text-muted-foreground">Повторить действие</span>
        <KbdGroup>
          <Kbd>Ctrl</Kbd>
          <Kbd>Shift</Kbd>
          <Kbd>Z</Kbd>
        </KbdGroup>
      </div>
      <div className="flex items-center justify-between gap-8 text-sm">
        <span className="text-muted-foreground">Добавить комментарий</span>
        <Kbd>C</Kbd>
      </div>
    </div>
  ),
};

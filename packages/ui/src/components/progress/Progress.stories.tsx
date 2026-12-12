import type { Meta, StoryObj } from "@storybook/react-vite";

import { Progress } from "./Progress";

const meta = {
  title: "UI/Progress",
  component: Progress,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Progress>;

export default meta;
type Story = StoryObj<typeof meta>;

export const States: Story = {
  args: {
    value: 68,
  },
  render: () => (
    <div className="flex w-80 flex-col gap-5">
      <Progress value={68} label="Синхронизация доски" showValue />
      <Progress value={100} tone="success" label="Надёжность пароля" showValue size="sm" />
      <Progress value={40} tone="warning" label="Квота хранилища" showValue />
      <Progress value={92} tone="destructive" label="Лимит файлов" showValue size="lg" />
      <Progress value={null} label="Подключение к комнате…" />
    </div>
  ),
};

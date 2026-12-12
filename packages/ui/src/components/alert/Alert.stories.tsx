import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "../button/Button";
import { Alert, AlertDescription, AlertTitle } from "./Alert";

const meta = {
  title: "UI/Alert",
  component: Alert,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Alert>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Variants: Story = {
  render: () => (
    <div className="flex w-[480px] flex-col gap-3">
      <Alert variant="info">
        <AlertTitle>Режим просмотра версии</AlertTitle>
        <AlertDescription>
          Вы просматриваете снимок от 14:30. Редактирование отключено.
        </AlertDescription>
      </Alert>
      <Alert variant="success">
        <AlertTitle>Изменения сохранены</AlertTitle>
        <AlertDescription>Все элементы доски синхронизированы с сервером.</AlertDescription>
      </Alert>
      <Alert
        variant="warning"
        action={
          <Button size="sm" variant="secondary">
            Повторить
          </Button>
        }
      >
        <AlertTitle>Нестабильное соединение</AlertTitle>
        <AlertDescription>Переподключаемся к серверу синхронизации…</AlertDescription>
      </Alert>
      <Alert variant="destructive" onDismiss={() => {}}>
        <AlertTitle>Нет доступа к доске</AlertTitle>
        <AlertDescription>Запросите права редактора у владельца пространства.</AlertDescription>
      </Alert>
    </div>
  ),
};

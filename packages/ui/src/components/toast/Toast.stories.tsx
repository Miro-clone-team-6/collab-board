import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "../button/Button";
import { ToastProvider, useToast } from "./Toast";

const meta = {
  title: "UI/Toast",
  component: ToastProvider,
  parameters: { layout: "centered" },
} satisfies Meta<typeof ToastProvider>;

export default meta;
type Story = StoryObj<typeof meta>;

function ToastDemo() {
  const { add } = useToast();

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        onClick={() =>
          add({
            type: "info",
            title: "Ссылка скопирована",
            description: "Отправьте её коллегам для совместной работы.",
          })
        }
      >
        Info
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          add({
            type: "success",
            title: "Доска сохранена",
            description: "Все изменения синхронизированы.",
          })
        }
      >
        Success
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          add({
            type: "warning",
            title: "Соединение нестабильно",
            description: "Неподтверждённая правка сохранена локально.",
          })
        }
      >
        Warning
      </Button>
      <Button
        variant="destructive"
        onClick={() =>
          add({
            type: "error",
            title: "Ошибка синхронизации",
            description: "Не удалось отправить изменения на сервер.",
          })
        }
      >
        Error
      </Button>
    </div>
  );
}

export const Default: Story = {
  render: () => (
    <ToastProvider>
      <ToastDemo />
    </ToastProvider>
  ),
};

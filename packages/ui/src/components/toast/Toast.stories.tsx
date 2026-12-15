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
  const { add, close } = useToast();

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap justify-center gap-2">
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
        <Button
          variant="secondary"
          onClick={() => {
            const id = add({
              type: "info",
              title: "Доска перемещена в архив",
              description: "Её можно восстановить в течение 30 дней.",
              actionProps: {
                children: "Отменить",
                onClick: () => close(id),
              },
            });
          }}
        >
          С действием
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            for (let i = 1; i <= 4; i += 1) {
              add({
                type: i % 2 === 0 ? "success" : "info",
                title: `Уведомление #${i}`,
                description: "Видимы не более 3 последних уведомлений (limit=3).",
              });
            }
          }}
        >
          Показать 4 (стек)
        </Button>
      </div>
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

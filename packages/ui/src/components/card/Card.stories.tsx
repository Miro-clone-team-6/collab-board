import type { Meta, StoryObj } from "@storybook/react-vite";

import { Badge } from "../badge/Badge";
import { Button } from "../button/Button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./Card";

const meta = {
  title: "UI/Card",
  component: Card,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const States: Story = {
  render: () => (
    <div className="grid w-[56rem] max-w-full gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card interactive>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Дорожная карта Q4</CardTitle>
            <Badge variant="primary">Активна</Badge>
          </div>
          <CardDescription>Изменена 2 часа назад</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Интерактивная карточка с подсветкой при наведении.
          </p>
        </CardContent>
        <CardFooter className="justify-end">
          <Button size="sm" variant="secondary">
            Открыть
          </Button>
        </CardFooter>
      </Card>

      <Card selected>
        <CardHeader>
          <CardTitle>Выбранная доска</CardTitle>
          <CardDescription>Рамка и контур primary</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Состояние активного выделения.</p>
        </CardContent>
      </Card>

      <Card disabled>
        <CardHeader>
          <CardTitle>Архивная доска</CardTitle>
          <CardDescription>Недоступное состояние</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Карточка заблокирована для кликов и фокуса.
          </p>
        </CardContent>
      </Card>

      <Card tone="danger">
        <CardHeader>
          <CardTitle>Опасная зона</CardTitle>
          <CardDescription>Необратимое действие</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Удаление пространства и всех его досок.</p>
        </CardContent>
        <CardFooter className="justify-end">
          <Button size="sm" variant="destructive">
            Удалить
          </Button>
        </CardFooter>
      </Card>
    </div>
  ),
};

import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "../button/Button";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./AlertDialog";

const meta = {
  title: "UI/AlertDialog",
  component: AlertDialogContent,
  parameters: { layout: "centered" },
} satisfies Meta<typeof AlertDialogContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DestructiveConfirm: Story = {
  render: () => (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        Удалить доску
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Удалить доску «Q4 Planning»?</AlertDialogTitle>
          <AlertDialogDescription>
            Доска переместится в корзину и будет безвозвратно удалена через 30 дней.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogBody>
          <p className="text-sm text-muted-foreground">
            Участники с открытой ссылкой сразу потеряют доступ к редактированию.
          </p>
        </AlertDialogBody>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="secondary" />}>Отмена</AlertDialogClose>
          <AlertDialogClose render={<Button variant="destructive" />}>Удалить</AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  ),
};

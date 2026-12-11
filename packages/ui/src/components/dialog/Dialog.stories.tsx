import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "../button/Button";
import { Field } from "../field/Field";
import { Input } from "../input/Input";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./Dialog";

const meta = {
  title: "UI/Dialog",
  component: DialogContent,
  parameters: { layout: "centered" },
} satisfies Meta<typeof DialogContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger render={<Button />}>Создать пространство</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Новое пространство</DialogTitle>
          <DialogDescription>
            Укажите название рабочего пространства для совместной работы команды.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field label="Название" htmlFor="workspace-name">
            <Input id="workspace-name" placeholder="Например, Design Team" />
          </Field>
        </DialogBody>
        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>Отмена</DialogClose>
          <DialogClose render={<Button />}>Создать</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};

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

const sampleSections = Array.from({ length: 12 }, (_, index) => ({
  id: `section-${index + 1}`,
  title: `Раздел ${index + 1}`,
  text: "Длинное содержимое модального окна прокручивается внутри DialogBody, а шапка и футер с кнопками остаются закреплёнными в области видимости.",
}));

export const TallContent: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger render={<Button variant="secondary" />}>Условия использования</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Политика совместной работы</DialogTitle>
          <DialogDescription>
            Пример длинного содержимого со скроллом внутри тела диалога.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          {sampleSections.map((section) => (
            <div key={section.id} className="flex flex-col gap-1">
              <p className="text-sm font-semibold text-foreground">{section.title}</p>
              <p className="text-sm text-muted-foreground">{section.text}</p>
            </div>
          ))}
        </DialogBody>
        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>Отмена</DialogClose>
          <DialogClose render={<Button />}>Принять условия</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};

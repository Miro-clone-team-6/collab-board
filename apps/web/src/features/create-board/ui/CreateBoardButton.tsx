"use client";

import { CreateBoardRequestSchema } from "@packages/contracts";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
} from "@packages/ui/components";
import { Plus } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useCreateBoard } from "../model/use-create-board";

export function CreateBoardButton() {
  const create = useCreateBoard();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const parsed = CreateBoardRequestSchema.safeParse({ title });
  const fieldError =
    title.length > 0 && !parsed.success ? "Введите название от 1 до 120 символов." : undefined;
  const formError = create.isError ? create.error.message : undefined;

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setTitle("");
      create.reset();
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!parsed.success) return;
    create.mutate(parsed.data.title, {
      onSuccess: () => onOpenChange(false),
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <Button className="w-full" size="lg" onClick={() => setOpen(true)}>
        <Plus className="size-4" />
        Новая доска
      </Button>
      <DialogContent>
        <form onSubmit={onSubmit}>
          <DialogHeader>
            <DialogTitle>Новая доска</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <Field label="Название" htmlFor="create-board-title">
              <Input
                id="create-board-title"
                value={title}
                aria-invalid={fieldError ? true : undefined}
                onChange={(event) => setTitle(event.target.value)}
              />
            </Field>
            {fieldError ? (
              <p role="alert" className="text-xs text-destructive">
                {fieldError}
              </p>
            ) : null}
            {formError ? (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Отмена
            </Button>
            <Button type="submit" loading={create.isPending} disabled={!parsed.success}>
              Создать
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

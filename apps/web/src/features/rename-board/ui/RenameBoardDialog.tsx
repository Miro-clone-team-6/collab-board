"use client";

import { RenameBoardRequestSchema } from "@packages/contracts";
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
import { type FormEvent, useState } from "react";
import type { Board } from "@/entities/board";
import { useRenameBoard } from "../model/use-rename-board";

export function RenameBoardDialog({
  board,
  open,
  onOpenChange,
}: {
  board: Board;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const rename = useRenameBoard();
  const [title, setTitle] = useState(board.title);
  const parsed = RenameBoardRequestSchema.safeParse({ title });
  const fieldError =
    title !== board.title && !parsed.success ? "Введите название от 1 до 120 символов." : undefined;
  const formError = rename.isError ? rename.error.message : undefined;

  function handleOpenChange(next: boolean) {
    onOpenChange(next);
    if (!next) {
      setTitle(board.title);
      rename.reset();
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!parsed.success) return;
    rename.mutate(
      { boardId: board.id, title: parsed.data.title },
      { onSuccess: () => handleOpenChange(false) },
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <form onSubmit={onSubmit}>
          <DialogHeader>
            <DialogTitle>Переименовать доску</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <Field label="Название" htmlFor={`rename-board-${board.id}`}>
              <Input
                id={`rename-board-${board.id}`}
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
            <Button type="button" variant="ghost" onClick={() => handleOpenChange(false)}>
              Отмена
            </Button>
            <Button type="submit" loading={rename.isPending} disabled={!parsed.success}>
              Сохранить
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

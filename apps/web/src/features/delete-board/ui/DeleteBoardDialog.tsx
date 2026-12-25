"use client";

import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
} from "@packages/ui/components";
import type { Board } from "@/entities/board";
import { useDeleteBoard } from "../model/use-delete-board";

export function DeleteBoardDialog({
  board,
  open,
  onOpenChange,
}: {
  board: Board;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const remove = useDeleteBoard();
  const formError = remove.isError ? remove.error.message : undefined;

  function handleOpenChange(next: boolean) {
    onOpenChange(next);
    if (!next) remove.reset();
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Удалить доску?</AlertDialogTitle>
          <AlertDialogDescription>
            «{board.title}» переместится в корзину. Восстановить её можно будет позже.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {formError ? (
          <AlertDialogBody>
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          </AlertDialogBody>
        ) : null}
        <AlertDialogFooter>
          <Button type="button" variant="ghost" onClick={() => handleOpenChange(false)}>
            Отмена
          </Button>
          <Button
            type="button"
            variant="destructive"
            loading={remove.isPending}
            onClick={() => {
              remove.mutate(board.id, { onSuccess: () => handleOpenChange(false) });
            }}
          >
            Удалить
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

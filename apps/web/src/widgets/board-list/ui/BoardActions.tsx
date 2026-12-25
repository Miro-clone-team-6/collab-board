"use client";

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@packages/ui/components";
import { MoreHorizontal } from "lucide-react";
import { useState } from "react";
import type { Board } from "@/entities/board";
import { useCopyBoard } from "@/features/copy-board";
import { DeleteBoardDialog } from "@/features/delete-board";
import { RenameBoardDialog } from "@/features/rename-board";

export function BoardActions({ board }: { board: Board }) {
  const copy = useCopyBoard();
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const canRename = board.role === "owner" || board.role === "editor";
  const canDelete = board.role === "owner";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon" aria-label={`Действия: ${board.title}`} />}
        >
          <MoreHorizontal className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {canRename ? (
            <DropdownMenuItem onClick={() => setRenameOpen(true)}>Переименовать</DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            disabled={copy.isPending}
            onClick={() => {
              copy.mutate(board.id);
            }}
          >
            Копировать
          </DropdownMenuItem>
          {canDelete ? (
            <DropdownMenuItem tone="destructive" onClick={() => setDeleteOpen(true)}>
              Удалить
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {copy.isError ? (
        <p role="alert" className="text-xs text-destructive">
          {copy.error.message}
        </p>
      ) : null}
      {canRename ? (
        <RenameBoardDialog board={board} open={renameOpen} onOpenChange={setRenameOpen} />
      ) : null}
      {canDelete ? (
        <DeleteBoardDialog board={board} open={deleteOpen} onOpenChange={setDeleteOpen} />
      ) : null}
    </>
  );
}

"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { boardsQueryKey, renameBoard } from "@/entities/board";

export function useRenameBoard() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ boardId, title }: { boardId: string; title: string }) =>
      renameBoard(boardId, { title }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: boardsQueryKey });
    },
  });
}

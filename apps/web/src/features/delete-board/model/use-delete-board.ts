"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { boardsQueryKey, deleteBoard } from "@/entities/board";

export function useDeleteBoard() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (boardId: string) => deleteBoard(boardId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: boardsQueryKey });
    },
  });
}

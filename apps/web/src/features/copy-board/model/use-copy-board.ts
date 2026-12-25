"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { boardsQueryKey, copyBoard } from "@/entities/board";

export function useCopyBoard() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (boardId: string) => copyBoard(boardId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: boardsQueryKey });
    },
  });
}

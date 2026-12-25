"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { boardsQueryKey, createBoard } from "@/entities/board";

export function useCreateBoard() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (title: string) => createBoard({ title }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: boardsQueryKey });
    },
  });
}

import { type BoardCard, BoardCardSchema, type RenameBoardRequest } from "@packages/contracts";

import { authRequest } from "@/shared/api/request";

export function renameBoard(boardId: string, body: RenameBoardRequest): Promise<BoardCard> {
  return authRequest(`/api/v1/boards/${boardId}`, {
    method: "PATCH",
    body,
    schema: BoardCardSchema,
  });
}

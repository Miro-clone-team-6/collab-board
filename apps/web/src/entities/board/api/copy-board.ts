import { type BoardCard, BoardCardSchema, type CopyBoardRequest } from "@packages/contracts";

import { authRequest } from "@/shared/api/request";

export function copyBoard(boardId: string, body: CopyBoardRequest = {}): Promise<BoardCard> {
  return authRequest(`/api/v1/boards/${boardId}/copy`, {
    method: "POST",
    body,
    schema: BoardCardSchema,
  });
}

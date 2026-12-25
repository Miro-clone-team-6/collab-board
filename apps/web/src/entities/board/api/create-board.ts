import { type BoardCard, BoardCardSchema, type CreateBoardRequest } from "@packages/contracts";

import { authRequest } from "@/shared/api/request";

export function createBoard(body: CreateBoardRequest): Promise<BoardCard> {
  return authRequest("/api/v1/boards", {
    method: "POST",
    body,
    schema: BoardCardSchema,
  });
}

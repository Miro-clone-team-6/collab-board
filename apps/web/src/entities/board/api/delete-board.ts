import { authRequest } from "@/shared/api/request";

const emptySchema = {
  safeParse(data: unknown) {
    return data === undefined
      ? ({ success: true, data: undefined } as const)
      : ({ success: false } as const);
  },
};

export function deleteBoard(boardId: string): Promise<void> {
  return authRequest(`/api/v1/boards/${boardId}`, {
    method: "DELETE",
    schema: emptySchema,
  });
}

import { z } from "zod";
import { BoardTitleSchema } from "./board-title";

export const BoardAccessRoleSchema = z.enum(["owner", "editor", "viewer"]);

export const BoardCardSchema = z.object({
  id: z.uuid(),
  title: BoardTitleSchema,
  updatedAt: z.iso.datetime(),
  role: BoardAccessRoleSchema,
});

export const BoardListResponseSchema = z.array(BoardCardSchema);

export type BoardAccessRole = z.infer<typeof BoardAccessRoleSchema>;
export type BoardCard = z.infer<typeof BoardCardSchema>;
export type BoardListResponse = z.infer<typeof BoardListResponseSchema>;

import { z } from "zod";
import { BoardAccessRoleSchema } from "./board-card";

// Только имя и аватар: email участников другим не показывается.
export const BoardMemberSchema = z.object({
  userId: z.uuid(),
  name: z.string(),
  avatarUrl: z.string().nullable(),
  role: BoardAccessRoleSchema,
  // У владельца нет записи об участии, его роль не меняется.
  version: z.uuid().nullable(),
});

export const BoardMemberListResponseSchema = z.array(BoardMemberSchema);

export const UpdateBoardMemberRequestSchema = z.strictObject({
  role: z.enum(["editor", "viewer"]),
  // Версия участника, которую видел отправитель.
  version: z.uuid().toLowerCase(),
});

export const BoardMemberParamsSchema = z.strictObject({
  id: z.uuid().toLowerCase(),
  userId: z.uuid().toLowerCase(),
});

export type BoardMember = z.infer<typeof BoardMemberSchema>;
export type BoardMemberListResponse = z.infer<typeof BoardMemberListResponseSchema>;
export type UpdateBoardMemberRequest = z.infer<typeof UpdateBoardMemberRequestSchema>;
export type BoardMemberParams = z.infer<typeof BoardMemberParamsSchema>;

import { z } from "zod";

export const BoardInviteRoleSchema = z.enum(["editor", "viewer"]);
export const BoardInviteStatusSchema = z.enum(["active", "expired", "revoked"]);

export const BoardInviteSchema = z.object({
  id: z.uuid(),
  role: BoardInviteRoleSchema,
  status: BoardInviteStatusSchema,
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  revokedAt: z.iso.datetime().nullable(),
});

export const CreateBoardInviteRequestSchema = z.strictObject({
  role: BoardInviteRoleSchema,
  expiresInDays: z.literal([1, 7, 30]).default(7),
});

// Секрет ссылки есть только в ответе на создание.
export const CreatedBoardInviteSchema = BoardInviteSchema.extend({ token: z.string().min(1) });

// Формат секрета не проверяется: неверная строка получает тот же отказ, что и неизвестная.
export const AcceptBoardInviteRequestSchema = z.strictObject({
  token: z.string().min(1).max(200),
});

export const BoardInviteListResponseSchema = z.array(BoardInviteSchema);

export const BoardInviteParamsSchema = z.strictObject({
  id: z.uuid().toLowerCase(),
  inviteId: z.uuid().toLowerCase(),
});

export type BoardInviteRole = z.infer<typeof BoardInviteRoleSchema>;
export type BoardInviteStatus = z.infer<typeof BoardInviteStatusSchema>;
export type BoardInvite = z.infer<typeof BoardInviteSchema>;
export type CreateBoardInviteRequest = z.infer<typeof CreateBoardInviteRequestSchema>;
export type CreatedBoardInvite = z.infer<typeof CreatedBoardInviteSchema>;
export type AcceptBoardInviteRequest = z.infer<typeof AcceptBoardInviteRequestSchema>;
export type BoardInviteListResponse = z.infer<typeof BoardInviteListResponseSchema>;
export type BoardInviteParams = z.infer<typeof BoardInviteParamsSchema>;

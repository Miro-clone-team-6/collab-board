import { z } from "zod";
import { UserResponseSchema } from "../auth/user";
import { BoardAccessRoleSchema } from "../boards/board-card";
import { BoardParamsSchema } from "../boards/board-params";
import {
  BoardFilesSchema,
  type BoardPatch,
  BoardPatchBroadcastSchema,
  type BoardSnapshot,
  BoardSnapshotSchema,
  BoardVersionedElementsSchema,
} from "./scene";

export const BoardSyncAuthSchema = z.object({ accessToken: z.string().min(1) });
export const BoardSyncConnectErrorSchema = z.object({
  code: z.enum(["unauthorized", "expired", "internal"]),
});

export const BoardIdSchema = BoardParamsSchema.shape.id;
const boardRequestSchema = z.object({ boardId: BoardIdSchema });
export const BoardJoinSchema = boardRequestSchema;
export const BoardLeaveSchema = boardRequestSchema;

const connectionIdSchema = z.string().min(1);
const cursorPositionSchema = z.object({ x: z.number(), y: z.number() });

export const BoardPresenceParticipantSchema = z.object({
  connectionId: connectionIdSchema,
  userId: UserResponseSchema.shape.id,
  username: z.string().trim().min(1),
  cursor: cursorPositionSchema.optional(),
});

export const BoardJoinAckSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    boardId: BoardIdSchema,
    role: BoardAccessRoleSchema,
    snapshot: BoardSnapshotSchema,
    // Старые версии API возвращают ACK без списка участников.
    participants: z.array(BoardPresenceParticipantSchema).optional(),
  }),
  z.object({
    ok: z.literal(false),
    reason: z.enum(["invalid", "not-found", "capacity", "busy", "internal"]),
  }),
]);
export const BoardLeaveAckSchema = z.object({ ok: z.boolean() });

export const BoardPresenceJoinedSchema = boardRequestSchema.extend({
  participant: BoardPresenceParticipantSchema,
});
export const BoardPresenceLeftSchema = boardRequestSchema.extend({
  connectionId: connectionIdSchema,
});
export const BoardPresenceCursorSchema = z.strictObject({
  boardId: BoardIdSchema,
  ...cursorPositionSchema.shape,
});
export const BoardPresenceCursorBroadcastSchema = boardRequestSchema.extend({
  connectionId: connectionIdSchema,
  ...cursorPositionSchema.shape,
});

export const BoardPatchConflictSchema = z.object({
  ok: z.literal(false),
  reason: z.literal("conflict"),
  elements: BoardVersionedElementsSchema,
});
export const BoardPatchRejectionSchema = z.object({
  ok: z.literal(false),
  reason: z.enum(["invalid", "limit", "not-joined", "forbidden", "busy", "internal"]),
});
const BoardPatchFileConflictSchema = z.object({
  ok: z.literal(false),
  reason: z.literal("file-conflict"),
  files: BoardFilesSchema.refine((files) => Object.keys(files).length > 0),
});
export const BoardPatchAckSchema = z.union([
  z.object({ ok: z.literal(true), data: BoardPatchBroadcastSchema }),
  BoardPatchConflictSchema,
  BoardPatchFileConflictSchema,
  BoardPatchRejectionSchema,
]);

export type BoardSyncAuth = z.infer<typeof BoardSyncAuthSchema>;
export type BoardSyncConnectError = z.infer<typeof BoardSyncConnectErrorSchema>;
export type BoardId = z.infer<typeof BoardIdSchema>;
export type BoardJoin = z.infer<typeof BoardJoinSchema>;
export type BoardLeave = z.infer<typeof BoardLeaveSchema>;
export type BoardJoinAck = z.infer<typeof BoardJoinAckSchema>;
export type BoardLeaveAck = z.infer<typeof BoardLeaveAckSchema>;
export type BoardPresenceParticipant = z.infer<typeof BoardPresenceParticipantSchema>;
export type BoardPresenceJoined = z.infer<typeof BoardPresenceJoinedSchema>;
export type BoardPresenceLeft = z.infer<typeof BoardPresenceLeftSchema>;
export type BoardPresenceCursor = z.infer<typeof BoardPresenceCursorSchema>;
export type BoardPresenceCursorBroadcast = z.infer<typeof BoardPresenceCursorBroadcastSchema>;
export type BoardPatchConflict = z.infer<typeof BoardPatchConflictSchema>;
export type BoardPatchRejection = z.infer<typeof BoardPatchRejectionSchema>;
export type BoardPatchAck = z.infer<typeof BoardPatchAckSchema>;

export type BoardSyncClientEvents = {
  "board.join": (request: BoardJoin, ack: (result: BoardJoinAck) => void) => void;
  "board.leave": (request: BoardLeave, ack: (result: BoardLeaveAck) => void) => void;
  "board.presence.cursor": (cursor: BoardPresenceCursor) => void;
  patch: (patch: BoardPatch, ack: (result: BoardPatchAck) => void) => void;
};

export type BoardSyncServerEvents = {
  "board.presence.joined": (event: BoardPresenceJoined) => void;
  "board.presence.left": (event: BoardPresenceLeft) => void;
  "board.presence.cursor": (cursor: BoardPresenceCursorBroadcast) => void;
  patch: (patch: BoardSnapshot) => void;
};

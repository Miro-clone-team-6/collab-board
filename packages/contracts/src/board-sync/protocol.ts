import { z } from "zod";
import {
  type BoardPatch,
  type BoardSnapshot,
  BoardSnapshotSchema,
  BoardVersionedElementSchema,
} from "./scene";

export const BoardIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const boardRequestSchema = z.object({ boardId: BoardIdSchema });
export const BoardJoinSchema = boardRequestSchema;
export const BoardLeaveSchema = boardRequestSchema;

export const BoardJoinAckSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), boardId: BoardIdSchema, snapshot: BoardSnapshotSchema }),
  z.object({ ok: z.literal(false) }),
]);
export const BoardLeaveAckSchema = z.object({ ok: z.boolean() });

export const BoardPatchConflictSchema = z.object({
  ok: z.literal(false),
  elements: z.array(BoardVersionedElementSchema),
});
export const BoardPatchAckSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), data: BoardSnapshotSchema }),
  BoardPatchConflictSchema,
]);

export type BoardId = z.infer<typeof BoardIdSchema>;
export type BoardJoin = z.infer<typeof BoardJoinSchema>;
export type BoardLeave = z.infer<typeof BoardLeaveSchema>;
export type BoardJoinAck = z.infer<typeof BoardJoinAckSchema>;
export type BoardLeaveAck = z.infer<typeof BoardLeaveAckSchema>;
export type BoardPatchConflict = z.infer<typeof BoardPatchConflictSchema>;
export type BoardPatchAck = z.infer<typeof BoardPatchAckSchema>;

export type BoardSyncClientEvents = {
  "board.join": (request: BoardJoin, ack: (result: BoardJoinAck) => void) => void;
  "board.leave": (request: BoardLeave, ack: (result: BoardLeaveAck) => void) => void;
  patch: (patch: BoardPatch, ack: (result: BoardPatchAck) => void) => void;
};

export type BoardSyncServerEvents = {
  patch: (patch: BoardSnapshot) => void;
};

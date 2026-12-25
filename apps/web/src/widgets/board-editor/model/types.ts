import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type {
  BoardAccessRole,
  BoardChange,
  BoardFiles,
  BoardJoinAck,
  BoardPatch,
  BoardPatchConflict,
  BoardSnapshot,
  BoardVersionedElement,
} from "@packages/contracts";

export type VersionedElement = Omit<BoardVersionedElement, "element"> & {
  element: ExcalidrawElement;
};
export type Change = Omit<BoardChange, "element"> & { element: ExcalidrawElement };
export type PendingPatch = { changes: Change[]; retryDeletion: boolean };
export type JoinFailure = Extract<BoardJoinAck, { ok: false }>["reason"];
export type PatchRefusal = "invalid" | "limit" | "file-conflict";
export type LocalRefusal = PatchRefusal | "interrupted";
export type ServerMessage =
  | { event: "snapshot"; role: BoardAccessRole; data: BoardSnapshot }
  | { event: "patch"; data: BoardSnapshot; own?: true }
  | { event: "conflict"; data: Pick<BoardPatchConflict, "elements"> }
  | { event: "rejected"; reason: PatchRefusal; patch: BoardPatch; canonicalFiles?: BoardFiles };

export type BoardConnectionStatus =
  | "connecting"
  | "connected"
  | "syncing"
  | "reconnecting"
  | "join-rejected"
  | "refresh-failed"
  | "conflict"
  | "join-capacity"
  | "view-only"
  | "view-only-drafts"
  | "edit-forbidden"
  | LocalRefusal;

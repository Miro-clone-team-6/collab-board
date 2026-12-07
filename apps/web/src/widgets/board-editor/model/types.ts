import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";

export type VersionedElement = { element: ExcalidrawElement; revision: number };
export type Change = { element: ExcalidrawElement; baseRevision: number | null };
export type PendingPatch = { changes: Change[]; retryDeletion: boolean };
export type SceneState = { elements: VersionedElement[]; files: BinaryFiles };
export type ScenePatch = { changes: Change[]; files: BinaryFiles };
export type PatchAck = { ok: true; data: SceneState } | { ok: false; elements: VersionedElement[] };
export type ServerMessage =
  | { event: "snapshot"; data: SceneState }
  | { event: "patch"; data: SceneState; own?: true }
  | { event: "conflict"; data: { elements: VersionedElement[] } };

export type BoardConnectionStatus =
  | "connecting"
  | "connected"
  | "syncing"
  | "reconnecting"
  | "join-rejected"
  | "conflict";

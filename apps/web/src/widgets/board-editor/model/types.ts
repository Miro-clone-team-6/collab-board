import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type {
  BoardChange,
  BoardPatchConflict,
  BoardSnapshot,
  BoardVersionedElement,
} from "@packages/contracts";

export type VersionedElement = Omit<BoardVersionedElement, "element"> & {
  element: ExcalidrawElement;
};
export type Change = Omit<BoardChange, "element"> & { element: ExcalidrawElement };
export type PendingPatch = { changes: Change[]; retryDeletion: boolean };
export type ServerMessage =
  | { event: "snapshot"; data: BoardSnapshot }
  | { event: "patch"; data: BoardSnapshot; own?: true }
  | { event: "conflict"; data: Pick<BoardPatchConflict, "elements"> };

export type BoardConnectionStatus =
  | "connecting"
  | "connected"
  | "syncing"
  | "reconnecting"
  | "join-rejected"
  | "conflict";

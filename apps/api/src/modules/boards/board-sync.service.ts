import { isDeepStrictEqual } from "node:util";
import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import {
  BOARD_SYNC_MAX_ELEMENTS,
  BOARD_SYNC_MAX_FILES,
  type BoardFiles,
  type BoardId,
  type BoardPatchAck,
  BoardPatchSchema,
  type BoardSnapshot,
  type BoardVersionedElement,
} from "@packages/contracts";

export const MAX_BOARDS = 64;
export const BOARD_IDLE_TTL_MS = 30 * 60 * 1000;
export const MAX_BOARD_BYTES = 8 * 1024 * 1024;
export const MAX_TOTAL_BOARD_BYTES = 64 * 1024 * 1024;

type BoardState = {
  elements: Map<string, BoardVersionedElement>;
  files: BoardFiles;
  revision: number;
  bytes: number;
  members: number;
  expiry?: NodeJS.Timeout;
};

type PatchResult = { ack: BoardPatchAck; broadcast?: BoardSnapshot };

function serializedBytes(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value)) + 1;
}

@Injectable()
export class BoardSyncService implements OnModuleDestroy {
  private readonly boards = new Map<BoardId, BoardState>();
  private totalBytes = 0;

  retainBoard(boardId: BoardId): boolean {
    let board = this.boards.get(boardId);
    if (!board) {
      if (this.boards.size >= MAX_BOARDS || this.totalBytes >= MAX_TOTAL_BOARD_BYTES) return false;
      board = {
        elements: new Map(),
        files: Object.create(null),
        revision: 0,
        bytes: 0,
        members: 0,
      };
      this.boards.set(boardId, board);
    }
    clearTimeout(board.expiry);
    delete board.expiry;
    board.members++;
    return true;
  }

  releaseBoard(boardId: BoardId): void {
    const board = this.boards.get(boardId);
    if (!board || board.members === 0 || --board.members > 0) return;

    if (board.bytes === 0) {
      this.boards.delete(boardId);
      return;
    }
    board.expiry = setTimeout(() => {
      this.boards.delete(boardId);
      this.totalBytes -= board.bytes;
    }, BOARD_IDLE_TTL_MS);
    board.expiry.unref();
  }

  onModuleDestroy(): void {
    for (const board of this.boards.values()) clearTimeout(board.expiry);
  }

  getSnapshot(boardId: BoardId): BoardSnapshot {
    const board = this.boards.get(boardId);
    return board
      ? { elements: [...board.elements.values()], files: { ...board.files } }
      : { elements: [], files: {} };
  }

  applyPatch(boardId: BoardId, data: unknown): PatchResult {
    const result = BoardPatchSchema.safeParse(data);
    if (!result.success) return { ack: { ok: false, reason: "invalid" } };

    const { changes, files } = result.data;
    const board = this.boards.get(boardId);
    if (!board?.members) return { ack: { ok: false, reason: "not-joined" } };

    const acceptedFiles: BoardFiles = Object.create(null);
    const addedFiles: BoardFiles = Object.create(null);
    let bytes = 0;
    for (const [id, file] of Object.entries(files)) {
      const current = board.files[id];
      if (current && (current.mimeType !== file.mimeType || current.dataURL !== file.dataURL)) {
        return { ack: { ok: false, reason: "file-conflict", files: { [id]: current } } };
      }
      acceptedFiles[id] = current ?? file;
      if (!current) {
        addedFiles[id] = file;
        bytes += serializedBytes([id, file]);
      }
    }

    // Пакет применяется атомарно, чтобы стикер и его подпись менялись вместе.
    if (
      changes.some(
        ({ element, baseRevision }) =>
          (board.elements.get(element.id)?.revision ?? null) !== baseRevision,
      )
    ) {
      const elements = changes.flatMap(({ element }) => board.elements.get(element.id) ?? []);
      return { ack: { ok: false, reason: "conflict", elements } };
    }

    const revision = board.revision + 1;
    const updated: BoardVersionedElement[] = [];
    let elementCount = board.elements.size;
    const elements = changes.map(({ element }) => {
      const current = board.elements.get(element.id);
      if (current && isDeepStrictEqual(current.element, element)) return current;

      const entry = { element, revision };
      updated.push(entry);
      bytes += serializedBytes(entry);
      if (current) bytes -= serializedBytes(current);
      else elementCount++;
      return entry;
    });

    if (
      elementCount > BOARD_SYNC_MAX_ELEMENTS ||
      Object.keys(board.files).length + Object.keys(addedFiles).length > BOARD_SYNC_MAX_FILES ||
      board.bytes + bytes > MAX_BOARD_BYTES ||
      this.totalBytes + bytes > MAX_TOTAL_BOARD_BYTES
    ) {
      return { ack: { ok: false, reason: "limit" } };
    }

    if (updated.length > 0) board.revision = revision;
    for (const entry of updated) board.elements.set(entry.element.id, entry);
    Object.assign(board.files, addedFiles);
    board.bytes += bytes;
    this.totalBytes += bytes;

    const ack = { ok: true, data: { elements, files: { ...acceptedFiles } } } as const;
    if (updated.length === 0 && Object.keys(addedFiles).length === 0) return { ack };
    return { ack, broadcast: { elements: updated, files: { ...addedFiles } } };
  }
}

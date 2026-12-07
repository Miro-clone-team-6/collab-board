import { Injectable } from "@nestjs/common";
import {
  type BoardFiles,
  type BoardId,
  type BoardPatchAck,
  BoardPatchSchema,
  type BoardSnapshot,
  type BoardVersionedElement,
} from "@packages/contracts";

type BoardState = {
  elements: Map<string, BoardVersionedElement>;
  files: BoardFiles;
  revision: number;
};

@Injectable()
export class BoardSyncService {
  private readonly boards = new Map<BoardId, BoardState>();

  private getBoard(boardId: BoardId): BoardState {
    let board = this.boards.get(boardId);
    if (!board) {
      board = { elements: new Map(), files: Object.create(null), revision: 0 };
      this.boards.set(boardId, board);
    }
    return board;
  }

  getSnapshot(boardId: BoardId): BoardSnapshot {
    const { elements, files } = this.getBoard(boardId);
    return { elements: [...elements.values()], files: { ...files } };
  }

  applyPatch(boardId: BoardId, data: unknown): BoardPatchAck {
    const result = BoardPatchSchema.safeParse(data);
    if (!result.success) {
      return { ok: false, elements: [] };
    }

    const board = this.getBoard(boardId);
    const { changes, files } = result.data;
    const ids = new Set(changes.map(({ element }) => element.id));
    // Пакет применяется атомарно, чтобы стикер и его подпись менялись вместе.
    if (
      ids.size !== changes.length ||
      changes.some(
        ({ element, baseRevision }) =>
          (board.elements.get(element.id)?.revision ?? null) !== baseRevision,
      )
    ) {
      const elements = [...ids].flatMap((id) => board.elements.get(id) ?? []);
      return { ok: false, elements };
    }

    const revision = ++board.revision;
    const elements = changes.map(({ element }) => {
      const entry = { element, revision };
      board.elements.set(element.id, entry);
      return entry;
    });
    Object.assign(board.files, files);
    return { ok: true, data: { elements, files } };
  }
}

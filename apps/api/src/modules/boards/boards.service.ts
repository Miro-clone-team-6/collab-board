import { Injectable } from "@nestjs/common";
import type {
  BoardAccessRole,
  BoardCard,
  BoardListQuery,
  BoardListResponse,
  CreateBoardRequest,
  RenameBoardRequest,
} from "@packages/contracts";
import { BoardAccessService } from "./board-access.service.js";
import { BoardAccessChanges } from "./board-access-changes.js";
import { decodeBoardListCursor, encodeBoardListCursor } from "./board-list-cursor.js";
import { BoardsRepository } from "./boards.repository.js";
import { BoardNotFoundError } from "./errors/board-not-found.error.js";

function toCard(
  board: { id: string; title: string; updatedAt: Date },
  role: BoardAccessRole,
): BoardCard {
  return { id: board.id, title: board.title, updatedAt: board.updatedAt.toISOString(), role };
}

function cursorValue(
  board: { title: string; updatedAt: Date; createdAt: Date },
  query: BoardListQuery,
): string {
  if (query.sort === "title") return board.title;
  if (query.sort === "createdAt") return board.createdAt.toISOString();
  return board.updatedAt.toISOString();
}

@Injectable()
export class BoardsService {
  constructor(
    private readonly boards: BoardsRepository,
    private readonly access: BoardAccessService,
    private readonly accessChanges: BoardAccessChanges,
  ) {}

  async list(userId: string, query: BoardListQuery): Promise<BoardListResponse> {
    const cursor =
      query.cursor === undefined ? undefined : decodeBoardListCursor(query, query.cursor);
    const boards = await this.boards.list(userId, query, cursor);
    const page = boards.slice(0, query.limit);
    const last = page.at(-1);
    return {
      items: page.map((board) => toCard(board, this.access.requireAccess(board, userId, "read"))),
      nextCursor:
        boards.length > query.limit && last !== undefined
          ? encodeBoardListCursor(query, { id: last.id, value: cursorValue(last, query) })
          : null,
    };
  }

  async create(userId: string, input: CreateBoardRequest): Promise<BoardCard> {
    const board = await this.boards.create(userId, input.title);
    return toCard(board, "owner");
  }

  async getById(userId: string, boardId: string): Promise<BoardCard> {
    const board = await this.boards.findActive(boardId, userId);
    if (!board) throw new BoardNotFoundError();
    return toCard(board, this.access.requireAccess(board, userId, "read"));
  }

  async rename(userId: string, boardId: string, input: RenameBoardRequest): Promise<BoardCard> {
    const board = await this.boards.update(boardId, userId, (current) => ({
      role: this.access.requireAccess(current, userId, "rename"),
      data: { title: input.title },
    }));
    return toCard(board, board.role);
  }

  async remove(userId: string, boardId: string): Promise<void> {
    let finishChange: ((invalidate: boolean) => void) | undefined;
    let invalidate = false;
    try {
      await this.boards.update(
        boardId,
        userId,
        (current) => {
          const role = this.access.requireAccess(current, userId, "delete");
          finishChange = this.accessChanges.beginChange(boardId);
          return { role, data: { deletedAt: new Date(), deletedById: userId } };
        },
        () => {
          invalidate = true;
        },
      );
      invalidate = true;
    } finally {
      finishChange?.(invalidate);
    }
  }
}

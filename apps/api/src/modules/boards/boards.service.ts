import { Injectable } from "@nestjs/common";
import type {
  BoardCard,
  BoardListResponse,
  CreateBoardRequest,
  RenameBoardRequest,
} from "@packages/contracts";
import { BoardAccessService } from "./board-access.service.js";
import { BoardAccessChanges } from "./board-access-changes.js";
import { toBoardCard } from "./board-card.js";
import { BoardsRepository } from "./boards.repository.js";
import { BoardNotFoundError } from "./errors/board-not-found.error.js";

@Injectable()
export class BoardsService {
  constructor(
    private readonly boards: BoardsRepository,
    private readonly access: BoardAccessService,
    private readonly accessChanges: BoardAccessChanges,
  ) {}

  async list(userId: string): Promise<BoardListResponse> {
    const boards = await this.boards.list(userId);
    return boards.map((board) =>
      toBoardCard(board, this.access.requireAccess(board, userId, "read")),
    );
  }

  async create(userId: string, input: CreateBoardRequest): Promise<BoardCard> {
    const board = await this.boards.create(userId, input.title);
    return toBoardCard(board, "owner");
  }

  async getById(userId: string, boardId: string): Promise<BoardCard> {
    const board = await this.boards.findActive(boardId, userId);
    if (!board) throw new BoardNotFoundError();
    return toBoardCard(board, this.access.requireAccess(board, userId, "read"));
  }

  async rename(userId: string, boardId: string, input: RenameBoardRequest): Promise<BoardCard> {
    const board = await this.boards.update(boardId, userId, (current) => ({
      role: this.access.requireAccess(current, userId, "rename"),
      data: { title: input.title },
    }));
    return toBoardCard(board, board.role);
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

import { Injectable } from "@nestjs/common";
import type { BoardAccessRole } from "@packages/contracts";
import { PrismaService } from "../../prisma/prisma.service.js";
import type { BoardAccessData } from "./board-access.service.js";
import { boardWriteTransaction, lockBoardAccess } from "./board-transaction.js";

const cardFields = { id: true, title: true, updatedAt: true } as const;

function visibleBoardFields(userId: string) {
  return {
    ...cardFields,
    ownerId: true,
    deletedAt: true,
    members: { where: { userId }, select: { userId: true, role: true } },
  } as const;
}

type BoardChange = {
  role: BoardAccessRole;
  data: { title: string } | { deletedAt: Date; deletedById: string };
};

@Injectable()
export class BoardsRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    // Prisma может загрузить участников вторым запросом. Оба читают один снимок.
    return this.prisma.$transaction(
      (tx) =>
        tx.board.findMany({
          where: {
            deletedAt: null,
            OR: [{ ownerId: userId }, { members: { some: { userId } } }],
          },
          select: visibleBoardFields(userId),
          orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        }),
      { isolationLevel: "RepeatableRead" },
    );
  }

  findActive(boardId: string, userId: string) {
    return this.prisma.$transaction(
      (tx) =>
        tx.board.findUnique({
          where: { id: boardId, deletedAt: null },
          select: visibleBoardFields(userId),
        }),
      { isolationLevel: "RepeatableRead" },
    );
  }

  create(ownerId: string, title: string) {
    return this.prisma.board.create({ data: { ownerId, title }, select: cardFields });
  }

  async update(
    boardId: string,
    userId: string,
    prepare: (board: BoardAccessData) => BoardChange,
    onUnconfirmedCommit?: () => void,
  ) {
    let updateCompleted = false;
    try {
      return await boardWriteTransaction(this.prisma, async (tx) => {
        const { role, data } = prepare(await lockBoardAccess(tx, boardId, userId));
        const updated = await tx.board.update({
          where: { id: boardId },
          data,
          select: cardFields,
        });
        updateCompleted = true;
        return { ...updated, role };
      });
    } catch (error) {
      // Если UPDATE вернулся, а транзакция завершилась ошибкой, доступ нужно
      // прочитать заново: клиент мог не получить подтверждение COMMIT.
      if (updateCompleted) onUnconfirmedCommit?.();
      throw error;
    }
  }
}

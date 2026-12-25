import { Injectable } from "@nestjs/common";
import type { BoardAccessRole } from "@packages/contracts";
import { Prisma } from "../../generated/prisma/client.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import type { BoardAccessData } from "./board-access.service.js";
import { BoardBusyError } from "./errors/board-busy.error.js";
import { BoardNotFoundError } from "./errors/board-not-found.error.js";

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

function isWriteTimeout(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === "P2010" || error.code === "P2039") {
    // В Prisma с adapter-pg SQLSTATE может находиться в причине ошибки драйвера.
    const driverError = error.meta?.driverAdapterError as
      | { cause?: { originalCode?: string } }
      | undefined;
    return error.meta?.code === "55P03" || driverError?.cause?.originalCode === "55P03";
  }
  if (error.code === "P2024" || error.code === "P1008") return true;
  // P2028 также используется для ошибок жизненного цикла транзакции.
  return (
    error.code === "P2028" &&
    (typeof error.meta?.timeout === "number" ||
      error.message.includes("Unable to start a transaction in the given time"))
  );
}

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
      return await this.prisma.$transaction(
        async (tx) => {
          // Ограничиваем ожидание каждой блокировки, локально для этой транзакции.
          await tx.$executeRaw`SET LOCAL lock_timeout = '2s'`;
          // Всегда блокируем сначала доску, затем членство. Обе блокировки действуют до COMMIT.
          const [board] = await tx.$queryRaw<{ ownerId: string }[]>`
            SELECT "ownerId" FROM boards
            WHERE id = ${boardId} AND "deletedAt" IS NULL
              AND ("ownerId" = ${userId} OR EXISTS (
                SELECT 1 FROM board_members
                WHERE "boardId" = ${boardId} AND "userId" = ${userId}
              ))
            FOR UPDATE
          `;
          if (!board) throw new BoardNotFoundError();

          const members =
            board.ownerId === userId
              ? []
              : await tx.$queryRaw<BoardAccessData["members"]>`
                  SELECT "userId", role::text AS role FROM board_members
                  WHERE "boardId" = ${boardId} AND "userId" = ${userId}
                  FOR SHARE
                `;
          const { role, data } = prepare({ ...board, deletedAt: null, members });
          const updated = await tx.board.update({
            where: { id: boardId },
            data,
            select: cardFields,
          });
          updateCompleted = true;
          return { ...updated, role };
        },
        { isolationLevel: "ReadCommitted", maxWait: 2000, timeout: 8000 },
      );
    } catch (error) {
      // Если UPDATE вернулся, а транзакция завершилась ошибкой, доступ нужно
      // прочитать заново: клиент мог не получить подтверждение COMMIT.
      if (updateCompleted) onUnconfirmedCommit?.();
      if (isWriteTimeout(error)) throw new BoardBusyError({ cause: error });
      throw error;
    }
  }
}

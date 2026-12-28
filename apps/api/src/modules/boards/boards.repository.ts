import { Injectable } from "@nestjs/common";
import type { BoardAccessRole, BoardListQuery } from "@packages/contracts";
import { Prisma } from "../../generated/prisma/client.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import type { BoardAccessData } from "./board-access.service.js";
import type { BoardListCursor } from "./board-list-cursor.js";
import { BoardBusyError } from "./errors/board-busy.error.js";
import { BoardNotFoundError } from "./errors/board-not-found.error.js";

const cardFields = { id: true, title: true, updatedAt: true } as const;
const listFields = { ...cardFields, createdAt: true } as const;

function visibleBoardFields(userId: string) {
  return {
    ...cardFields,
    ownerId: true,
    deletedAt: true,
    members: { where: { userId }, select: { userId: true, role: true } },
  } as const;
}

function visibleListFields(userId: string) {
  return {
    ...listFields,
    ownerId: true,
    deletedAt: true,
    members: { where: { userId }, select: { userId: true, role: true } },
  } as const;
}

function accessWhere(userId: string): Prisma.BoardWhereInput {
  return {
    deletedAt: null,
    OR: [{ ownerId: userId }, { members: { some: { userId } } }],
  };
}

function listWhere(
  userId: string,
  query: BoardListQuery,
  cursor: BoardListCursor | undefined,
): Prisma.BoardWhereInput {
  const filters: Prisma.BoardWhereInput[] = [accessWhere(userId)];
  if (query.scope === "owned") filters.push({ ownerId: userId });
  if (query.scope === "shared") {
    filters.push({ ownerId: { not: userId }, members: { some: { userId } } });
  }
  if (query.role === "owner") filters.push({ ownerId: userId });
  if (query.role === "editor" || query.role === "viewer") {
    filters.push({ members: { some: { userId, role: query.role } } });
  }
  if (query.q !== undefined) {
    filters.push({ title: { contains: query.q, mode: "insensitive" } });
  }
  if (query.updatedFrom !== undefined || query.updatedTo !== undefined) {
    filters.push({
      updatedAt: {
        ...(query.updatedFrom !== undefined ? { gte: new Date(query.updatedFrom) } : {}),
        ...(query.updatedTo !== undefined ? { lte: new Date(query.updatedTo) } : {}),
      },
    });
  }
  if (cursor !== undefined) filters.push(cursorWhere(query, cursor));
  return { AND: filters };
}

function cursorWhere(query: BoardListQuery, cursor: BoardListCursor): Prisma.BoardWhereInput {
  const afterId = { id: { gt: cursor.id } };
  if (query.sort === "title") {
    return query.order === "asc"
      ? { OR: [{ title: { gt: cursor.value } }, { title: cursor.value, ...afterId }] }
      : { OR: [{ title: { lt: cursor.value } }, { title: cursor.value, ...afterId }] };
  }
  const value = new Date(cursor.value);
  const field = query.sort;
  return query.order === "asc"
    ? { OR: [{ [field]: { gt: value } }, { [field]: value, ...afterId }] }
    : { OR: [{ [field]: { lt: value } }, { [field]: value, ...afterId }] };
}

function listOrderBy(query: BoardListQuery): Prisma.BoardOrderByWithRelationInput[] {
  return [{ [query.sort]: query.order }, { id: "asc" }];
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

  list(userId: string, query: BoardListQuery, cursor: BoardListCursor | undefined) {
    // Prisma может загрузить участников вторым запросом. Оба читают один снимок.
    return this.prisma.$transaction(
      (tx) =>
        tx.board.findMany({
          where: listWhere(userId, query, cursor),
          select: visibleListFields(userId),
          orderBy: listOrderBy(query),
          take: query.limit + 1,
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

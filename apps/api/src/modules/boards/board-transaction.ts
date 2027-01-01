import { Prisma } from "../../generated/prisma/client.js";
import type { PrismaService } from "../../prisma/prisma.service.js";
import type { BoardAccessData } from "./board-access.service.js";
import { BoardBusyError } from "./errors/board-busy.error.js";
import { BoardNotFoundError } from "./errors/board-not-found.error.js";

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

// Транзакция записи по доске: ограниченное ожидание замков и BoardBusyError при таймауте.
export async function boardWriteTransaction<T>(
  prisma: PrismaService,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        // Ограничиваем ожидание каждой блокировки, локально для этой транзакции.
        await tx.$executeRaw`SET LOCAL lock_timeout = '2s'`;
        return run(tx);
      },
      { isolationLevel: "ReadCommitted", maxWait: 2000, timeout: 8000 },
    );
  } catch (error) {
    if (isWriteTimeout(error)) throw new BoardBusyError({ cause: error });
    throw error;
  }
}

// Блокирует доску, доступную пользователю, и читает его членство.
export async function lockBoardAccess(
  tx: Prisma.TransactionClient,
  boardId: string,
  userId: string,
): Promise<BoardAccessData> {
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
  return { ...board, deletedAt: null, members };
}

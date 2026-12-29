import { Injectable } from "@nestjs/common";
import type { BoardAccessRole, BoardInviteRole } from "@packages/contracts";
import { PrismaService } from "../../prisma/prisma.service.js";
import type { BoardAccessData } from "./board-access.service.js";
import { boardWriteTransaction, lockBoardAccess } from "./board-transaction.js";
import { InviteNotFoundError } from "./errors/invite-not-found.error.js";

const inviteFields = {
  id: true,
  role: true,
  createdAt: true,
  expiresAt: true,
  revokedAt: true,
} as const;

type NewInvite = {
  tokenHash: string;
  role: BoardInviteRole;
  createdAt: Date;
  expiresAt: Date;
};

export type StoredInvite = {
  id: string;
  role: BoardInviteRole;
  createdAt: Date;
  expiresAt: Date | null;
  revokedAt: Date | null;
};

@Injectable()
export class InvitesRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(boardId: string, userId: string, prepare: (board: BoardAccessData) => NewInvite) {
    return boardWriteTransaction(this.prisma, async (tx) => {
      const invite = prepare(await lockBoardAccess(tx, boardId, userId));
      return tx.boardInvite.create({
        data: { ...invite, boardId, createdById: userId },
        select: inviteFields,
      });
    });
  }

  // Доска и ее приглашения читаются из одного снимка.
  findForList(boardId: string, userId: string) {
    return this.prisma.$transaction(
      (tx) =>
        tx.board.findUnique({
          where: { id: boardId, deletedAt: null },
          select: {
            ownerId: true,
            deletedAt: true,
            members: { where: { userId }, select: { userId: true, role: true } },
            invites: {
              // Приглашения без срока приложение не создает и не показывает.
              where: { expiresAt: { not: null } },
              orderBy: [{ createdAt: "desc" }, { id: "asc" }],
              select: inviteFields,
            },
          },
        }),
      { isolationLevel: "RepeatableRead" },
    );
  }

  revoke(
    boardId: string,
    userId: string,
    inviteId: string,
    authorize: (board: BoardAccessData) => void,
  ) {
    return boardWriteTransaction(this.prisma, async (tx) => {
      authorize(await lockBoardAccess(tx, boardId, userId));
      // Фильтр по boardId не дает отозвать приглашение чужой доски.
      const where = { id: inviteId, boardId };
      const { count } = await tx.boardInvite.updateMany({
        where: { ...where, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      // Повторный отзыв не меняет дату, но отличается от отсутствующего приглашения.
      if (count === 0 && !(await tx.boardInvite.findFirst({ where, select: { id: true } }))) {
        throw new InviteNotFoundError();
      }
    });
  }

  // Читает без замка и только доску: по ней понятно, какую строку блокировать.
  async findBoardId(tokenHash: string): Promise<string | undefined> {
    const invite = await this.prisma.boardInvite.findUnique({
      where: { tokenHash },
      select: { boardId: true },
    });
    return invite?.boardId;
  }

  accept(
    boardId: string,
    tokenHash: string,
    userId: string,
    requireUsable: (invite: StoredInvite | null) => StoredInvite,
  ) {
    return boardWriteTransaction(this.prisma, async (tx) => {
      // Без фильтра по участию: принимающий еще не участник.
      const [locked] = await tx.$queryRaw<{ ownerId: string }[]>`
        SELECT "ownerId" FROM boards
        WHERE id = ${boardId} AND "deletedAt" IS NULL
        FOR UPDATE
      `;
      if (!locked) throw new InviteNotFoundError();

      // Приглашение читается заново под замком: его могли отозвать, пока ждали.
      const invite = requireUsable(
        await tx.boardInvite.findUnique({ where: { tokenHash }, select: inviteFields }),
      );
      const board = await tx.board.findUniqueOrThrow({
        where: { id: boardId },
        select: { id: true, title: true, updatedAt: true },
      });

      let role: BoardAccessRole = "owner";
      if (locked.ownerId !== userId) {
        const member = await tx.boardMember.findUnique({
          where: { boardId_userId: { boardId, userId } },
          select: { role: true },
        });
        if (!member) {
          await tx.boardMember.create({
            data: { boardId, userId, role: invite.role, inviteId: invite.id },
          });
        }
        role = member?.role ?? invite.role;
      }
      return { board, role };
    });
  }
}

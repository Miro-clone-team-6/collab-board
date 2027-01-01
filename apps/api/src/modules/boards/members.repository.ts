import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { BoardInviteRole } from "@packages/contracts";
import { PrismaService } from "../../prisma/prisma.service.js";
import type { BoardAccessData } from "./board-access.service.js";
import { boardWriteTransaction, lockBoardAccess } from "./board-transaction.js";
import { MemberNotFoundError } from "./errors/member-not-found.error.js";

const profileFields = { name: true, avatarUrl: true } as const;
const memberFields = {
  userId: true,
  role: true,
  version: true,
  user: { select: profileFields },
} as const;

export type StoredMember = {
  userId: string;
  role: BoardInviteRole;
  version: string;
  user: { name: string; avatarUrl: string | null };
};

// null означает, что участника нужно удалить.
type MemberWrite = { role: BoardInviteRole } | null;

@Injectable()
export class MembersRepository {
  constructor(private readonly prisma: PrismaService) {}

  // Доска, владелец и участники читаются из одного снимка.
  findForList(boardId: string) {
    return this.prisma.$transaction(
      (tx) =>
        tx.board.findUnique({
          where: { id: boardId, deletedAt: null },
          select: {
            ownerId: true,
            deletedAt: true,
            owner: { select: profileFields },
            members: { orderBy: [{ createdAt: "asc" }, { userId: "asc" }], select: memberFields },
          },
        }),
      { isolationLevel: "RepeatableRead" },
    );
  }

  async change(
    boardId: string,
    actorId: string,
    memberId: string,
    authorize: (board: BoardAccessData) => void,
    decide: (member: StoredMember) => MemberWrite | "keep",
    onUnconfirmedCommit: () => void,
  ): Promise<StoredMember> {
    let written = false;
    try {
      return await boardWriteTransaction(this.prisma, async (tx) => {
        authorize(await lockBoardAccess(tx, boardId, actorId));
        const where = { boardId_userId: { boardId, userId: memberId } };
        // Без FOR UPDATE: строку участника блокирует только сама запись, после beginChange.
        const member = await tx.boardMember.findUnique({ where, select: memberFields });
        if (!member) throw new MemberNotFoundError();

        const write = decide(member);
        if (write === "keep") return member;
        const result = write
          ? await tx.boardMember.update({
              where,
              data: { ...write, version: randomUUID() },
              select: memberFields,
            })
          : await tx.boardMember.delete({ where, select: memberFields });
        written = true;
        return result;
      });
    } catch (error) {
      // Запись прошла, но подтверждения COMMIT нет: права надо перечитать.
      if (written) onUnconfirmedCommit();
      throw error;
    }
  }
}

import { Injectable } from "@nestjs/common";
import type {
  BoardAccessRole,
  BoardMember,
  BoardMemberListResponse,
  UpdateBoardMemberRequest,
} from "@packages/contracts";
import { type BoardAccessData, BoardAccessService } from "./board-access.service.js";
import { BoardAccessChanges } from "./board-access-changes.js";
import { BoardForbiddenError } from "./errors/board-forbidden.error.js";
import { BoardNotFoundError } from "./errors/board-not-found.error.js";
import { MemberConflictError } from "./errors/member-conflict.error.js";
import { MembersRepository, type StoredMember } from "./members.repository.js";

function toMember(
  userId: string,
  profile: { name: string; avatarUrl: string | null },
  role: BoardAccessRole,
  version: string | null,
): BoardMember {
  return { userId, name: profile.name, avatarUrl: profile.avatarUrl, role, version };
}

@Injectable()
export class MembersService {
  constructor(
    private readonly members: MembersRepository,
    private readonly access: BoardAccessService,
    private readonly accessChanges: BoardAccessChanges,
  ) {}

  async list(userId: string, boardId: string): Promise<BoardMemberListResponse> {
    const board = await this.members.findForList(boardId);
    if (!board) throw new BoardNotFoundError();
    this.access.requireAccess(board, userId, "read");
    return [
      toMember(board.ownerId, board.owner, "owner", null),
      ...board.members.map((member) =>
        toMember(member.userId, member.user, member.role, member.version),
      ),
    ];
  }

  async update(
    userId: string,
    boardId: string,
    memberId: string,
    input: UpdateBoardMemberRequest,
  ): Promise<BoardMember> {
    const member = await this.change(userId, boardId, memberId, (current) => {
      // Повтор, который ничего не меняет, успешен и с прежней версией.
      if (current.role === input.role) return "keep";
      // Роль успели сменить: команда устарела и не должна отменять это решение.
      if (current.version !== input.version) throw new MemberConflictError();
      return { role: input.role };
    });
    return toMember(member.userId, member.user, member.role, member.version);
  }

  async remove(userId: string, boardId: string, memberId: string): Promise<void> {
    await this.change(userId, boardId, memberId, () => null);
  }

  private async change(
    userId: string,
    boardId: string,
    memberId: string,
    decide: (member: StoredMember) => { role: StoredMember["role"] } | null | "keep",
  ): Promise<StoredMember> {
    let finishChange: ((invalidate: boolean) => void) | undefined;
    let invalidate = false;
    try {
      const member = await this.members.change(
        boardId,
        userId,
        memberId,
        (board) => this.requireManageable(board, userId, memberId),
        (current) => {
          const write = decide(current);
          // Отключаем соединения, только если права действительно меняются.
          if (write !== "keep") finishChange = this.accessChanges.beginChange(boardId, memberId);
          return write;
        },
        () => {
          invalidate = true;
        },
      );
      invalidate = true;
      return member;
    } finally {
      finishChange?.(invalidate);
    }
  }

  private requireManageable(board: BoardAccessData, userId: string, memberId: string): void {
    this.access.requireAccess(board, userId, "manageAccess");
    // Владельца нельзя ни понизить, ни удалить.
    if (memberId === board.ownerId) throw new BoardForbiddenError();
  }
}

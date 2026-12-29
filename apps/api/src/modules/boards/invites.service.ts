import { Injectable } from "@nestjs/common";
import type {
  AcceptBoardInviteRequest,
  BoardCard,
  BoardInvite,
  BoardInviteListResponse,
  BoardInviteStatus,
  CreateBoardInviteRequest,
  CreatedBoardInvite,
} from "@packages/contracts";
import { BoardAccessService } from "./board-access.service.js";
import { toBoardCard } from "./board-card.js";
import { InviteNotFoundError } from "./errors/invite-not-found.error.js";
import { createInviteToken, hashInviteToken } from "./invite-token.js";
import { InvitesRepository, type StoredInvite } from "./invites.repository.js";

const DAY_MS = 24 * 60 * 60 * 1000;

// Приглашение без срока приложение не создает и считает недействительным.
function inviteStatus(
  invite: Pick<StoredInvite, "expiresAt" | "revokedAt">,
  now: Date,
): BoardInviteStatus {
  if (invite.revokedAt) return "revoked";
  return invite.expiresAt && invite.expiresAt > now ? "active" : "expired";
}

// Вызывается только для приглашений со сроком: созданных приложением.
function toInvite(invite: StoredInvite, now: Date): BoardInvite {
  return {
    id: invite.id,
    role: invite.role,
    status: inviteStatus(invite, now),
    createdAt: invite.createdAt.toISOString(),
    expiresAt: (invite.expiresAt as Date).toISOString(),
    revokedAt: invite.revokedAt?.toISOString() ?? null,
  };
}

function requireUsable<T extends StoredInvite>(invite: T | null): T {
  // Время берется в момент вызова: под замком оно уже позже ожидания.
  if (!invite || inviteStatus(invite, new Date()) !== "active") throw new InviteNotFoundError();
  return invite;
}

@Injectable()
export class InvitesService {
  constructor(
    private readonly invites: InvitesRepository,
    private readonly access: BoardAccessService,
  ) {}

  async create(
    userId: string,
    boardId: string,
    input: CreateBoardInviteRequest,
  ): Promise<CreatedBoardInvite> {
    const token = createInviteToken();
    const invite = await this.invites.create(boardId, userId, (board) => {
      this.access.requireAccess(board, userId, "manageAccess");
      const createdAt = new Date();
      return {
        tokenHash: hashInviteToken(token),
        role: input.role,
        createdAt,
        expiresAt: new Date(createdAt.getTime() + input.expiresInDays * DAY_MS),
      };
    });
    return { ...toInvite(invite, new Date()), token };
  }

  async list(userId: string, boardId: string): Promise<BoardInviteListResponse> {
    const board = await this.invites.findForList(boardId, userId);
    this.access.requireAccess(board, userId, "manageAccess");
    const now = new Date();
    return (board?.invites ?? []).map((invite) => toInvite(invite, now));
  }

  async revoke(userId: string, boardId: string, inviteId: string): Promise<void> {
    await this.invites.revoke(boardId, userId, inviteId, (board) => {
      this.access.requireAccess(board, userId, "manageAccess");
    });
  }

  async accept(userId: string, input: AcceptBoardInviteRequest): Promise<BoardCard> {
    const tokenHash = hashInviteToken(input.token);
    // Отзыв и срок необратимы, поэтому негодная ссылка отклоняется, не занимая замок доски.
    // Годная проверяется еще раз под замком.
    const { boardId } = requireUsable(await this.invites.findByTokenHash(tokenHash));
    const { board, role } = await this.invites.accept(boardId, tokenHash, userId, requireUsable);
    return toBoardCard(board, role);
  }
}

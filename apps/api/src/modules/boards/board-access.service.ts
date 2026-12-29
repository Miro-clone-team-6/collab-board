import { Injectable } from "@nestjs/common";
import type { BoardAccessRole } from "@packages/contracts";
import { BoardForbiddenError } from "./errors/board-forbidden.error.js";
import { BoardNotFoundError } from "./errors/board-not-found.error.js";

type BoardAction = "read" | "edit" | "rename" | "delete" | "manageAccess";

export interface BoardAccessData {
  ownerId: string;
  deletedAt: Date | null;
  members: readonly { userId: string; role: Exclude<BoardAccessRole, "owner"> }[];
}

const allowedRoles: Record<BoardAction, readonly BoardAccessRole[]> = {
  read: ["owner", "editor", "viewer"],
  edit: ["owner", "editor"],
  rename: ["owner", "editor"],
  delete: ["owner"],
  manageAccess: ["owner"],
};

@Injectable()
export class BoardAccessService {
  requireAccess(
    board: BoardAccessData | null,
    userId: string,
    action: BoardAction,
  ): BoardAccessRole {
    const role = this.resolveRole(board, userId);
    if (!this.allows(role, action)) throw new BoardForbiddenError();
    return role;
  }

  allows(role: BoardAccessRole, action: BoardAction): boolean {
    return allowedRoles[action].includes(role);
  }

  private resolveRole(board: BoardAccessData | null, userId: string): BoardAccessRole {
    if (board === null || board.deletedAt !== null) throw new BoardNotFoundError();
    if (board.ownerId === userId) return "owner";

    const member = board.members.find((entry) => entry.userId === userId);
    if (!member) throw new BoardNotFoundError();
    return member.role;
  }
}

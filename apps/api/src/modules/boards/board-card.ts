import type { BoardAccessRole, BoardCard } from "@packages/contracts";

export function toBoardCard(
  board: { id: string; title: string; updatedAt: Date },
  role: BoardAccessRole,
): BoardCard {
  return { id: board.id, title: board.title, updatedAt: board.updatedAt.toISOString(), role };
}

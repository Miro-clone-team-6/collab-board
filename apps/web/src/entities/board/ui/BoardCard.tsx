import type { BoardCard as BoardCardData } from "@packages/contracts";
import { Typography } from "@packages/ui/components";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatDate } from "@/shared/lib/date/format-date";

const ROLE_LABEL = {
  owner: "Владелец",
  editor: "Редактор",
  viewer: "Наблюдатель",
} as const;

export function BoardCard({ board, actions }: { board: BoardCardData; actions?: ReactNode }) {
  return (
    <article className="flex flex-col gap-3 rounded-lg border p-4 text-left">
      <div className="flex items-start justify-between gap-2">
        <Link href={`/board?boardId=${board.id}`} className="min-w-0 flex-1">
          <Typography as="h3" variant="body-medium">
            {board.title}
          </Typography>
        </Link>
        {actions}
      </div>
      <Typography variant="caption" className="text-muted-foreground">
        {ROLE_LABEL[board.role]} · изменена {formatDate(board.updatedAt)}
      </Typography>
    </article>
  );
}

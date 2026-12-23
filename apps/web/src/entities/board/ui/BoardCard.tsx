import { Typography } from "@packages/ui/components";
import { formatDate } from "@/shared/lib/date/format-date";
import type { Board } from "../model/types";

export function BoardCard({ board }: { board: Board }) {
  return (
    <article className="rounded-lg border p-4 text-left">
      <Typography as="h3" variant="body-medium">
        {board.title}
      </Typography>
      <Typography variant="caption" className="text-muted-foreground">
        Изменена {formatDate(board.updatedAt)}
      </Typography>
    </article>
  );
}

import { Button } from "@packages/ui/components";
import { cn } from "cn";
import { MessageSquare, X } from "lucide-react";
import type { Ref } from "react";

type BoardCommentsPanelProps = {
  open: boolean | undefined;
  closeButton: Ref<HTMLButtonElement>;
  onClose: () => void;
};

export function BoardCommentsPanel({ open, closeButton, onClose }: BoardCommentsPanelProps) {
  return (
    <aside
      id="board-comments"
      aria-labelledby="board-comments-title"
      className={cn(
        "absolute inset-y-0 right-0 z-10 w-80 max-w-full shrink-0 flex-col border-l border-border bg-card shadow-lg md:static md:shadow-none",
        open === undefined ? "hidden md:flex" : open ? "flex" : "hidden",
      )}
    >
      <div className="grid gap-2 px-4 pt-4 pb-2">
        <div className="flex items-center justify-between gap-2">
          <h2 id="board-comments-title" className="font-semibold">
            Комментарии
          </h2>
          <Button
            ref={closeButton}
            variant="ghost"
            size="icon"
            aria-label="Закрыть комментарии"
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-muted p-1">
          <Button variant="ghost" size="xs" disabled>
            Все
          </Button>
          <Button
            variant="ghost"
            size="xs"
            disabled
            aria-pressed="true"
            className="bg-card text-accent-foreground shadow-xs disabled:opacity-100"
          >
            Открытые
          </Button>
          <Button variant="ghost" size="xs" disabled>
            Решённые
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="flex items-center gap-3 rounded-xl bg-muted p-4 text-sm text-muted-foreground">
          <MessageSquare aria-hidden="true" className="size-4 shrink-0" />
          <p>Пока нет комментариев</p>
        </div>
      </div>
    </aside>
  );
}

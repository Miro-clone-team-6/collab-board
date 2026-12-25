import {
  Button,
  Navbar,
  NavbarActions,
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTrigger,
  Separator,
  Typography,
} from "@packages/ui/components";
import { cn } from "cn";
import { ChevronDown, MessageSquare, RotateCw, Share2, Workflow } from "lucide-react";
import Link from "next/link";
import type { KeyboardEventHandler, Ref } from "react";
import { ThemeToggle } from "@/features/toggle-theme";
import type { BoardConnectionStatus } from "../model/types";

const connectionIndicator: Record<
  BoardConnectionStatus,
  { label: string; shortLabel: string; color: string; hasDetails?: boolean; retry?: string }
> = {
  connecting: {
    label: "Подключение к доске",
    shortLabel: "Подключение",
    color: "bg-muted-foreground",
  },
  connected: { label: "Доска подключена", shortLabel: "Подключено", color: "bg-success" },
  "view-only": {
    label: "Только просмотр",
    shortLabel: "Только просмотр",
    color: "bg-muted-foreground",
  },
  "view-only-drafts": {
    label:
      "Только просмотр. Несохранённые правки доступны в этой вкладке после возврата права редактирования",
    shortLabel: "Только просмотр",
    color: "bg-warning",
    hasDetails: true,
  },
  "edit-forbidden": {
    label: "Право редактирования отозвано. Неотправленные правки остаются в этой вкладке",
    shortLabel: "Нет права редактирования",
    color: "bg-destructive",
    hasDetails: true,
  },
  syncing: { label: "Синхронизация правок", shortLabel: "Сохранение", color: "bg-primary" },
  reconnecting: {
    label: "Соединение с доской восстанавливается",
    shortLabel: "Восстановление",
    color: "bg-primary",
  },
  "join-rejected": {
    label: "Не удалось подключиться к доске",
    shortLabel: "Ошибка связи",
    color: "bg-destructive",
    hasDetails: true,
  },
  "refresh-failed": {
    label: "Не удалось обновить сессию для подключения к доске",
    shortLabel: "Ошибка обновления",
    color: "bg-destructive",
    hasDetails: true,
    retry: "Повторить подключение",
  },
  "join-capacity": {
    label: "Достигнут лимит досок. Подключитесь позже",
    shortLabel: "Лимит досок",
    color: "bg-destructive",
    hasDetails: true,
    retry: "Повторить подключение",
  },
  invalid: {
    label: "Правка осталась локальной. Проверьте её данные и размер",
    shortLabel: "Ошибка",
    color: "bg-destructive",
    hasDetails: true,
    retry: "Повторить отправку",
  },
  limit: {
    label: "Достигнут лимит доски. Правка осталась локальной",
    shortLabel: "Лимит доски",
    color: "bg-destructive",
    hasDetails: true,
    retry: "Повторить отправку",
  },
  "file-conflict": {
    label: "Конфликт файлов. Правка осталась локальной",
    shortLabel: "Конфликт",
    color: "bg-destructive",
    hasDetails: true,
    retry: "Повторить отправку",
  },
  interrupted: {
    label: "Неподтверждённая правка осталась локальной",
    shortLabel: "Правка локально",
    color: "bg-warning",
    hasDetails: true,
    retry: "Повторить отправку",
  },
  conflict: {
    label: "Конфликт правок. Показано состояние сервера",
    shortLabel: "Конфликт",
    color: "bg-destructive",
    hasDetails: true,
  },
};

type BoardEditorHeaderProps = {
  connection: BoardConnectionStatus;
  onRetry: () => void;
  commentsOpen: boolean;
  commentsTrigger: Ref<HTMLButtonElement>;
  onCommentsKeyDown: KeyboardEventHandler<HTMLButtonElement>;
  onToggleComments: () => void;
};

export function BoardEditorHeader({
  connection,
  onRetry,
  commentsOpen,
  commentsTrigger,
  onCommentsKeyDown,
  onToggleComments,
}: BoardEditorHeaderProps) {
  const { label, shortLabel, color, hasDetails, retry } = connectionIndicator[connection];
  const statusText = (
    <>
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", color)} />
      <span className="truncate sm:hidden">{shortLabel}</span>
      <span className="hidden truncate sm:inline">
        {connection === "view-only-drafts" ? shortLabel : label}
      </span>
    </>
  );
  const statusClassName =
    "flex min-w-0 items-center gap-1 rounded-lg bg-muted px-1.5 py-1.5 text-xs text-muted-foreground sm:gap-1.5 sm:px-2";

  return (
    <Navbar className="relative z-10 h-16 gap-2 bg-card px-3 shadow-xs sm:gap-4 sm:px-6">
      <Link
        href="/"
        aria-label="CollabBoard — на главную"
        className="flex shrink-0 items-center gap-2 rounded-lg font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Workflow aria-hidden="true" className="size-4" />
        </span>
        <span className="hidden text-lg lg:inline">CollabBoard</span>
      </Link>
      <Separator orientation="vertical" className="hidden h-5 self-center sm:block" />
      <Typography as="h1" variant="body-medium" className="min-w-0">
        <span className="sr-only min-[375px]:hidden">Доска</span>
        <span className="hidden truncate px-2 py-1.5 min-[375px]:block">Доска</span>
      </Typography>
      <NavbarActions className="min-w-0 shrink gap-0.5 sm:gap-2 lg:gap-4">
        <output className={hasDetails ? "sr-only" : statusClassName}>
          <span className="sr-only">{label}</span>
          {!hasDetails && (
            <span aria-hidden="true" className="contents">
              {statusText}
            </span>
          )}
        </output>
        {hasDetails && (
          <Popover key={connection}>
            <PopoverTrigger
              render={<Button variant="ghost" />}
              aria-label={`Статус синхронизации: ${label}`}
              className={cn(statusClassName, "h-auto shrink font-normal")}
            >
              {statusText}
              <ChevronDown aria-hidden="true" className="size-3 shrink-0" />
            </PopoverTrigger>
            <PopoverContent aria-label="Статус синхронизации">
              <PopoverDescription>{label}</PopoverDescription>
            </PopoverContent>
          </Popover>
        )}
        {retry && (
          <Button variant="outline" size="icon" aria-label={retry} title={retry} onClick={onRetry}>
            <RotateCw aria-hidden="true" />
          </Button>
        )}
        <Button
          size="icon"
          disabled
          aria-label="Поделиться"
          className={cn("sm:hidden", retry && "hidden")}
        >
          <Share2 aria-hidden="true" />
        </Button>
        <Button size="sm" disabled className="hidden sm:inline-flex">
          <Share2 aria-hidden="true" />
          Поделиться
        </Button>
        <Button
          ref={commentsTrigger}
          variant="ghost"
          size="icon"
          aria-label="Комментарии"
          aria-expanded={commentsOpen}
          aria-controls="board-comments"
          onClick={onToggleComments}
          onKeyDown={onCommentsKeyDown}
        >
          <MessageSquare aria-hidden="true" />
        </Button>
        <ThemeToggle />
      </NavbarActions>
    </Navbar>
  );
}

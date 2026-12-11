import {
  Avatar,
  AvatarFallback,
  Button,
  Navbar,
  NavbarActions,
  Separator,
} from "@packages/ui/components";
import { MessageSquare, RotateCw, Share2, Workflow } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/features/toggle-theme";
import type { BoardConnectionStatus } from "../model/types";

const connectionIndicator = {
  connecting: { label: "Подключение к доске", color: "bg-muted-foreground" },
  connected: { label: "Доска подключена", color: "bg-success" },
  syncing: { label: "Синхронизация правок", color: "bg-primary" },
  reconnecting: { label: "Соединение с доской восстанавливается", color: "bg-primary" },
  "join-rejected": { label: "Не удалось подключиться к доске", color: "bg-destructive" },
  "join-capacity": { label: "Достигнут лимит досок. Подключитесь позже", color: "bg-destructive" },
  invalid: {
    label: "Правка осталась локальной. Проверьте её данные и размер",
    color: "bg-destructive",
  },
  limit: { label: "Достигнут лимит доски. Правка осталась локальной", color: "bg-destructive" },
  "file-conflict": { label: "Конфликт файлов. Правка осталась локальной", color: "bg-destructive" },
  interrupted: {
    label: "Неподтверждённая правка осталась локальной",
    color: "bg-muted-foreground",
  },
  conflict: { label: "Конфликт правок. Показано состояние сервера", color: "bg-destructive" },
} satisfies Record<BoardConnectionStatus, { label: string; color: string }>;

type BoardEditorHeaderProps = {
  connection: BoardConnectionStatus;
  onRetry: () => void;
  desktopCommentsOpen: boolean;
  mobileCommentsOpen: boolean;
  onToggleDesktopComments: () => void;
  onToggleMobileComments: () => void;
};

export function BoardEditorHeader({
  connection,
  onRetry,
  desktopCommentsOpen,
  mobileCommentsOpen,
  onToggleDesktopComments,
  onToggleMobileComments,
}: BoardEditorHeaderProps) {
  const { label, color } = connectionIndicator[connection];
  const retryLabel =
    connection === "join-capacity"
      ? "Повторить подключение"
      : connection === "invalid" ||
          connection === "limit" ||
          connection === "file-conflict" ||
          connection === "interrupted"
        ? "Повторить отправку"
        : null;

  return (
    <Navbar className="z-10 h-16 gap-2 bg-card px-3 shadow-xs sm:gap-4 sm:px-6">
      <Link
        href="/boards"
        aria-label="CollabBoard — к списку досок"
        className="flex shrink-0 items-center gap-2 rounded-lg font-semibold focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Workflow aria-hidden="true" className="size-4" />
        </span>
        <span className="hidden text-lg lg:inline">CollabBoard</span>
      </Link>
      <Separator orientation="vertical" className="hidden h-5 self-center sm:block" />
      <h1 className="truncate rounded-lg bg-accent px-2 py-1.5 text-sm font-semibold text-accent-foreground sm:text-base">
        Доска
      </h1>
      <NavbarActions className="min-w-0 shrink gap-1 sm:gap-2 lg:gap-4">
        <ul className="hidden shrink-0 -space-x-2 lg:flex" aria-label="Пример участников">
          <li>
            <Avatar className="ring-2 ring-card">
              <AvatarFallback className="bg-generation-subtle text-xs font-semibold text-generation">
                М
              </AvatarFallback>
            </Avatar>
          </li>
          <li>
            <Avatar className="ring-2 ring-card">
              <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">
                С
              </AvatarFallback>
            </Avatar>
          </li>
          <li>
            <Avatar className="ring-2 ring-card">
              <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">
                +2
              </AvatarFallback>
            </Avatar>
          </li>
        </ul>
        <output
          title={label}
          className="flex min-w-0 items-center gap-1.5 rounded-lg px-1 text-xs text-muted-foreground sm:bg-muted sm:px-2 sm:py-1.5"
        >
          <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${color}`} />
          <span className="sr-only truncate sm:not-sr-only">{label}</span>
        </output>
        {retryLabel && (
          <Button
            variant="outline"
            size="icon"
            aria-label={retryLabel}
            title={retryLabel}
            onClick={onRetry}
          >
            <RotateCw aria-hidden="true" />
          </Button>
        )}
        <Button
          size="sm"
          disabled
          aria-label="Поделиться"
          className="size-8 px-0 disabled:opacity-70 sm:h-9 sm:w-auto sm:gap-1.5 sm:px-4"
        >
          <Share2 aria-hidden="true" />
          <span className="hidden sm:inline">Поделиться</span>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Комментарии"
          aria-expanded={desktopCommentsOpen}
          aria-controls="board-comments"
          onClick={onToggleDesktopComments}
          className="hidden md:inline-flex"
        >
          <MessageSquare aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Комментарии"
          aria-expanded={mobileCommentsOpen}
          aria-controls="board-comments"
          onClick={onToggleMobileComments}
          className="md:hidden"
        >
          <MessageSquare aria-hidden="true" />
        </Button>
        <ThemeToggle />
      </NavbarActions>
    </Navbar>
  );
}

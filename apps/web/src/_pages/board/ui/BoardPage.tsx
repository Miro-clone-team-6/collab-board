import { BoardIdSchema } from "@packages/contracts";
import { BoardEditor } from "@/widgets/board-editor";

export async function BoardPage({ searchParams }: PageProps<"/board">) {
  const { boardId = "default" } = await searchParams;
  const parsedBoardId = BoardIdSchema.safeParse(boardId);

  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <header className="shrink-0 border-b border-border px-4 py-2">
        <h1 className="font-semibold">Доска</h1>
      </header>
      <div className="relative min-h-0 flex-1">
        {parsedBoardId.success ? (
          <BoardEditor boardId={parsedBoardId.data} />
        ) : (
          <p className="p-4">
            Укажите boardId длиной от 1 до 64 символов. Допустимы латинские буквы, цифры, дефис и
            подчёркивание.
          </p>
        )}
      </div>
    </main>
  );
}

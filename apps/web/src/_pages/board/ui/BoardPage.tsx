import { BoardIdSchema } from "@packages/contracts";
import { BoardEditor } from "@/widgets/board-editor";

export async function BoardPage({ searchParams }: PageProps<"/board">) {
  const { boardId = "default" } = await searchParams;
  const parsedBoardId = BoardIdSchema.safeParse(boardId);

  if (parsedBoardId.success) {
    return <BoardEditor key={parsedBoardId.data} boardId={parsedBoardId.data} />;
  }

  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <header className="flex h-16 shrink-0 items-center border-b border-border px-4 sm:px-6">
        <h1 className="font-semibold">Доска</h1>
      </header>
      <p className="p-4">
        Укажите boardId длиной от 1 до 64 символов. Допустимы латинские буквы, цифры, дефис и
        подчёркивание.
      </p>
    </main>
  );
}

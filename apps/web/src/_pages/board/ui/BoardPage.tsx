import { BoardIdSchema } from "@packages/contracts";
import { buttonVariants, Navbar } from "@packages/ui/components";
import Link from "next/link";
import { BoardEditor } from "@/widgets/board-editor";

export async function BoardPage({ searchParams }: PageProps<"/board">) {
  const { boardId = "default" } = await searchParams;
  const parsedBoardId = BoardIdSchema.safeParse(boardId);

  if (parsedBoardId.success) {
    return <BoardEditor boardId={parsedBoardId.data} />;
  }

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <Navbar className="h-16 justify-between bg-card sm:px-6">
        <h1 className="font-semibold">Доска</h1>
        <Link href="/" className={buttonVariants({ variant: "ghost" })}>
          На главную
        </Link>
      </Navbar>
      <main className="p-4 sm:px-6">
        Укажите boardId длиной от 1 до 64 символов. Допустимы латинские буквы, цифры, дефис и
        подчёркивание.
      </main>
    </div>
  );
}

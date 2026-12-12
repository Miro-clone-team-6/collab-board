import { BoardIdSchema } from "@packages/contracts";
import { buttonVariants, Navbar, Typography } from "@packages/ui/components";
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
        <Typography as="h1" variant="toolbar">
          Доска
        </Typography>
        <Link href="/" className={buttonVariants({ variant: "ghost" })}>
          На главную
        </Link>
      </Navbar>
      <main className="flex flex-col gap-1 p-4 sm:px-6">
        <Typography as="h2" variant="section">
          Некорректная ссылка на доску
        </Typography>
        <Typography variant="body" className="text-muted-foreground">
          Проверьте ссылку или вернитесь на главную страницу
        </Typography>
      </main>
    </div>
  );
}

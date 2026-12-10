import { getBoards } from "@/entities/board";
import { BoardList } from "@/widgets/board-list";
import { Navbar } from "@/widgets/navbar";
import { MobileSidebar, Sidebar } from "@/widgets/sidebar";

export function BoardsPage() {
  const boards = getBoards();

  return (
    <div className="flex min-h-screen bg-canvas-bg text-foreground">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar menu={<MobileSidebar />} />
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 sm:p-6">
          <h1 className="text-3xl font-extrabold tracking-tight">Доски</h1>
          <BoardList boards={boards} />
        </main>
      </div>
    </div>
  );
}

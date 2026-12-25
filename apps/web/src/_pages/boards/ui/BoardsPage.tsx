import { Typography } from "@packages/ui/components";
import { Suspense } from "react";
import { BoardFilters } from "@/features/filter-boards";
import { BoardList } from "@/widgets/board-list";
import { Navbar } from "@/widgets/navbar";
import { MobileSidebar, Sidebar } from "@/widgets/sidebar";

export function BoardsPage() {
  return (
    <div className="flex min-h-screen bg-canvas-bg text-foreground">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar menu={<MobileSidebar />} />
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 sm:p-6">
          <Typography as="h1" variant="h1">
            Доски
          </Typography>
          <Suspense fallback={<p className="text-sm text-muted-foreground">Загрузка фильтров…</p>}>
            <BoardFilters />
            <BoardList />
          </Suspense>
        </main>
      </div>
    </div>
  );
}

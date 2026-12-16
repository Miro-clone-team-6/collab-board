"use client";

import { buttonVariants, Typography } from "@packages/ui/components";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { getBoards } from "@/entities/board";
import { meQueryOptions } from "@/entities/user";
import { getHealth } from "@/shared/api/get-health";
import { BoardList } from "@/widgets/board-list";
import { Navbar } from "@/widgets/navbar";
import { MobileSidebar, Sidebar } from "@/widgets/sidebar";

export function HomePage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) => getHealth(signal),
  });
  const { data: user, isPending: isUserPending } = useQuery(meQueryOptions);
  const recentBoards = getBoards().slice(0, 2);

  return (
    <div className="flex min-h-screen bg-canvas-bg text-foreground">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar menu={<MobileSidebar />} />
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Typography as="h1" variant="h1">
              {isUserPending ? "Загрузка…" : user ? `Привет, ${user.name}` : "Привет"}
            </Typography>
            <Link href="/board" className={buttonVariants()}>
              Открыть редактор
            </Link>
          </div>

          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <Typography as="h2" variant="h2">
                Недавние доски
              </Typography>
              <Link href="/boards" className="text-sm underline">
                Все доски
              </Link>
            </div>
            <BoardList boards={recentBoards} />
          </section>

          <section className="rounded-lg border p-4 text-sm">
            <p className="font-semibold">Статус бэкенда через TanStack Query:</p>
            {isLoading && <p className="text-muted-foreground">Загрузка...</p>}
            {error ? <p className="text-red-500">Ошибка подключения к API</p> : null}
            {data ? (
              <p className="mt-1 font-mono text-emerald-500">
                Status: {data.status} | DB: {data.database} | Uptime: {Math.round(data.uptime)}s
              </p>
            ) : null}
          </section>
        </main>
      </div>
    </div>
  );
}

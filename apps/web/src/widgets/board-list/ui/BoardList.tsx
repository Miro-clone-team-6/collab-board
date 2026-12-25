"use client";

import {
  Button,
  EmptyState,
  EmptyStateActions,
  EmptyStateDescription,
  EmptyStateTitle,
  Skeleton,
} from "@packages/ui/components";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { BoardCard, boardListQueryKey, listBoards } from "@/entities/board";
import { CreateBoardButton } from "@/features/create-board";
import {
  boardListQueryFromFilters,
  hasBoardListFilters,
  parseBoardListFilters,
} from "@/features/filter-boards";
import { BoardActions } from "./BoardActions";

export function BoardList() {
  const searchParams = useSearchParams();
  const filters = parseBoardListFilters(searchParams);
  const query = boardListQueryFromFilters(filters);
  const boards = useInfiniteQuery({
    queryKey: boardListQueryKey({
      q: filters.q,
      scope: filters.scope,
      role: filters.role,
      updatedFrom: filters.updatedFrom,
      updatedTo: filters.updatedTo,
      sort: filters.sort,
      order: filters.order,
    }),
    queryFn: ({ pageParam, signal }) => listBoards(query, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const items = boards.data?.pages.flatMap((page) => page.items) ?? [];
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !boards.hasNextPage || boards.isFetchingNextPage) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void boards.fetchNextPage();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [boards]);

  if (boards.isPending) {
    return (
      <ul
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        aria-busy="true"
        aria-label="Загрузка досок"
      >
        {["a", "b", "c", "d", "e", "f"].map((key) => (
          <li key={key}>
            <Skeleton className="h-24 w-full" />
          </li>
        ))}
      </ul>
    );
  }

  if (boards.isError) {
    return (
      <EmptyState surface="card">
        <EmptyStateTitle>Не удалось загрузить доски</EmptyStateTitle>
        <EmptyStateDescription>{boards.error.message}</EmptyStateDescription>
        <EmptyStateActions>
          <Button type="button" loading={boards.isFetching} onClick={() => void boards.refetch()}>
            Повторить
          </Button>
        </EmptyStateActions>
      </EmptyState>
    );
  }

  if (items.length === 0) {
    const filtered = hasBoardListFilters(filters);
    return (
      <EmptyState surface="card">
        <EmptyStateTitle>{filtered ? "Ничего не найдено" : "Досок пока нет"}</EmptyStateTitle>
        <EmptyStateDescription>
          {filtered
            ? "Измените поиск или фильтры, чтобы увидеть другие доски."
            : "Создайте первую доску, чтобы начать работу."}
        </EmptyStateDescription>
        {filtered ? null : (
          <EmptyStateActions>
            <CreateBoardButton />
          </EmptyStateActions>
        )}
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((board) => (
          <li key={board.id}>
            <BoardCard board={board} actions={<BoardActions board={board} />} />
          </li>
        ))}
      </ul>
      <div ref={sentinel} />
      {boards.isFetchingNextPage ? (
        <p className="text-center text-sm text-muted-foreground">Загружаем ещё…</p>
      ) : null}
    </div>
  );
}

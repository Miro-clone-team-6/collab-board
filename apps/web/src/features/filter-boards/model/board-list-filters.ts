import { type BoardListQuery, BoardListQuerySchema } from "@packages/contracts";

export type BoardListFilters = Omit<BoardListQuery, "cursor" | "limit">;

export function parseBoardListFilters(params: URLSearchParams): BoardListFilters {
  const parsed = BoardListQuerySchema.safeParse({
    q: params.get("q") ?? undefined,
    scope: params.get("scope") ?? undefined,
    role: params.get("role") ?? undefined,
    updatedFrom: params.get("updatedFrom") ?? undefined,
    updatedTo: params.get("updatedTo") ?? undefined,
    sort: params.get("sort") ?? undefined,
    order: params.get("order") ?? undefined,
  });
  const query = parsed.success ? parsed.data : BoardListQuerySchema.parse({});
  return {
    scope: query.scope,
    sort: query.sort,
    order: query.order,
    ...(query.q !== undefined ? { q: query.q } : {}),
    ...(query.role !== undefined ? { role: query.role } : {}),
    ...(query.updatedFrom !== undefined ? { updatedFrom: query.updatedFrom } : {}),
    ...(query.updatedTo !== undefined ? { updatedTo: query.updatedTo } : {}),
  };
}

export function boardListQueryFromFilters(filters: BoardListFilters): BoardListQuery {
  return BoardListQuerySchema.parse(filters);
}

export function hasBoardListFilters(filters: BoardListFilters): boolean {
  return (
    filters.q !== undefined ||
    filters.scope !== "all" ||
    filters.role !== undefined ||
    filters.updatedFrom !== undefined ||
    filters.updatedTo !== undefined
  );
}

export function dateInputToStart(value: string): string | undefined {
  return value === "" ? undefined : `${value}T00:00:00.000Z`;
}

export function dateInputToEnd(value: string): string | undefined {
  return value === "" ? undefined : `${value}T23:59:59.999Z`;
}

export function isoToDateInput(value: string | undefined): string {
  return value === undefined ? "" : value.slice(0, 10);
}

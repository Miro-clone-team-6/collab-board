import {
  type BoardListQuery,
  type BoardListResponse,
  BoardListResponseSchema,
} from "@packages/contracts";

import { authRequest } from "@/shared/api/request";

function toSearchParams(query: BoardListQuery, cursor: string | undefined): string {
  const params = new URLSearchParams();
  params.set("limit", String(query.limit));
  params.set("scope", query.scope);
  params.set("sort", query.sort);
  params.set("order", query.order);
  if (query.q !== undefined) params.set("q", query.q);
  if (query.role !== undefined) params.set("role", query.role);
  if (query.updatedFrom !== undefined) params.set("updatedFrom", query.updatedFrom);
  if (query.updatedTo !== undefined) params.set("updatedTo", query.updatedTo);
  if (cursor !== undefined) params.set("cursor", cursor);
  return params.toString();
}

export function listBoards(
  query: BoardListQuery,
  cursor: string | undefined,
  signal?: AbortSignal,
): Promise<BoardListResponse> {
  return authRequest(`/api/v1/boards?${toSearchParams(query, cursor)}`, {
    schema: BoardListResponseSchema,
    ...(signal ? { signal } : {}),
  });
}

import { BadRequestException } from "@nestjs/common";
import type { BoardListQuery } from "@packages/contracts";

export type BoardListCursor = {
  id: string;
  value: string;
};

type CursorPayload = BoardListCursor & {
  key: string;
};

export function boardListFilterKey(query: BoardListQuery): string {
  return JSON.stringify({
    q: query.q ?? null,
    scope: query.scope,
    role: query.role ?? null,
    updatedFrom: query.updatedFrom ?? null,
    updatedTo: query.updatedTo ?? null,
    sort: query.sort,
    order: query.order,
  });
}

export function encodeBoardListCursor(query: BoardListQuery, cursor: BoardListCursor): string {
  const payload: CursorPayload = { key: boardListFilterKey(query), ...cursor };
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export function decodeBoardListCursor(query: BoardListQuery, cursor: string): BoardListCursor {
  try {
    const payload = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as unknown;
    if (!isCursorPayload(payload) || payload.key !== boardListFilterKey(query)) {
      throw new BadRequestException("Invalid cursor");
    }
    return { id: payload.id, value: payload.value };
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    throw new BadRequestException("Invalid cursor");
  }
}

function isCursorPayload(value: unknown): value is CursorPayload {
  if (value === null || typeof value !== "object") return false;
  const payload = value as Record<string, unknown>;
  return (
    typeof payload.key === "string" &&
    typeof payload.id === "string" &&
    payload.id.length > 0 &&
    typeof payload.value === "string"
  );
}

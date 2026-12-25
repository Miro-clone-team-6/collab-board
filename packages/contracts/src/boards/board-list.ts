import { z } from "zod";
import { BoardAccessRoleSchema, BoardCardSchema } from "./board-card";
import { BoardTitleSchema } from "./board-title";

export const BOARD_LIST_DEFAULT_LIMIT = 24;
export const BOARD_LIST_MAX_LIMIT = 50;

export const BoardListScopeSchema = z.enum(["all", "owned", "shared"]);
export const BoardListSortSchema = z.enum(["updatedAt", "createdAt", "title"]);
export const BoardListOrderSchema = z.enum(["asc", "desc"]);

function emptyToUndefined(value: unknown): unknown {
  return value === "" || value === undefined ? undefined : value;
}

function trimSearch(value: unknown): unknown {
  if (value === undefined || value === "") return undefined;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

const optionalQuery = <T extends z.ZodType>(schema: T) =>
  z.preprocess(emptyToUndefined, schema.optional());

export const BoardListQuerySchema = z
  .strictObject({
    limit: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(BOARD_LIST_MAX_LIMIT).default(BOARD_LIST_DEFAULT_LIMIT),
    ),
    cursor: optionalQuery(z.string().min(1).max(512)),
    q: z.preprocess(trimSearch, BoardTitleSchema.optional()),
    scope: z.preprocess(emptyToUndefined, BoardListScopeSchema.default("all")),
    role: optionalQuery(BoardAccessRoleSchema),
    updatedFrom: optionalQuery(z.iso.datetime()),
    updatedTo: optionalQuery(z.iso.datetime()),
    sort: z.preprocess(emptyToUndefined, BoardListSortSchema.default("updatedAt")),
    order: z.preprocess(emptyToUndefined, BoardListOrderSchema.default("desc")),
  })
  .refine(
    (query) =>
      query.updatedFrom === undefined ||
      query.updatedTo === undefined ||
      query.updatedFrom <= query.updatedTo,
    { message: "updatedFrom must be before or equal to updatedTo", path: ["updatedFrom"] },
  );

export const BoardListResponseSchema = z.strictObject({
  items: z.array(BoardCardSchema),
  nextCursor: z.string().min(1).nullable(),
});

export type BoardListScope = z.infer<typeof BoardListScopeSchema>;
export type BoardListSort = z.infer<typeof BoardListSortSchema>;
export type BoardListOrder = z.infer<typeof BoardListOrderSchema>;
export type BoardListQuery = z.infer<typeof BoardListQuerySchema>;
export type BoardListResponse = z.infer<typeof BoardListResponseSchema>;

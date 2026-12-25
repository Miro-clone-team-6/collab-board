import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BOARD_LIST_DEFAULT_LIMIT,
  BoardCardSchema,
  BoardListQuerySchema,
  BoardListResponseSchema,
  BoardParamsSchema,
  CopyBoardRequestSchema,
  CreateBoardRequestSchema,
  RenameBoardRequestSchema,
} from "@packages/contracts";

const card = {
  id: "0f1d2c3b-4a59-4687-9c0d-1e2f3a4b5c6d",
  title: "Ретро спринта",
  updatedAt: "2026-12-16T12:00:00.000Z",
  role: "owner",
};

for (const [action, schema] of [
  ["create", CreateBoardRequestSchema],
  ["rename", RenameBoardRequestSchema],
]) {
  test(`${action} trims the title before checking the 1–120 character limit`, () => {
    for (const title of ["Я", card.title, "я".repeat(120), "Доска 📝"]) {
      assert.deepEqual(schema.parse({ title: `  ${title}  ` }), { title });
    }
    for (const title of ["", " \t\n", "я".repeat(121), null, 42]) {
      assert.equal(schema.safeParse({ title }).success, false, JSON.stringify(title));
    }
  });

  test(`${action} rejects NUL and unpaired Unicode surrogates`, () => {
    for (const title of ["A\u0000B", "A\uD800B", "A\uDC00B"]) {
      assert.equal(schema.safeParse({ title }).success, false, JSON.stringify(title));
    }
  });

  test(`${action} requires a title and rejects extra fields`, () => {
    assert.equal(schema.safeParse({}).success, false);
    for (const extra of [{ ownerId: card.id }, { role: "editor" }, { deletedAt: null }]) {
      assert.equal(schema.safeParse({ title: card.title, ...extra }).success, false);
    }
  });
}

test("REST board params require a UUID even for valid sync room names", () => {
  assert.deepEqual(BoardParamsSchema.parse({ id: card.id }), { id: card.id });
  assert.deepEqual(BoardParamsSchema.parse({ id: card.id.toUpperCase() }), { id: card.id });
  for (const params of [{}, { id: "default" }, { id: 1 }, { id: card.id, role: "owner" }]) {
    assert.equal(BoardParamsSchema.safeParse(params).success, false);
  }
});

test("board cards expose only public fields for each effective role", () => {
  for (const role of ["owner", "editor", "viewer"]) {
    const expected = { ...card, role };
    const stored = { ...expected, ownerId: card.id, deletedAt: null, members: [] };
    assert.deepEqual(BoardCardSchema.parse(stored), expected);
  }
});

test("board cards require a UUID, a title, a UTC timestamp and a known role", () => {
  for (const invalid of [
    { id: "default" },
    { title: " " },
    { updatedAt: "2026-12-16" },
    { updatedAt: "2026-12-16T12:00:00+03:00" },
    { role: "admin" },
    { role: undefined },
  ]) {
    assert.equal(BoardCardSchema.safeParse({ ...card, ...invalid }).success, false);
  }
});

test("board lists accept a page of cards and a nullable cursor", () => {
  assert.deepEqual(BoardListResponseSchema.parse({ items: [], nextCursor: null }), {
    items: [],
    nextCursor: null,
  });
  assert.deepEqual(BoardListResponseSchema.parse({ items: [card], nextCursor: "next" }), {
    items: [card],
    nextCursor: "next",
  });
  assert.equal(BoardListResponseSchema.safeParse([card]).success, false);
  assert.equal(
    BoardListResponseSchema.safeParse({ items: [{ ...card, id: "bad" }], nextCursor: null })
      .success,
    false,
  );
});

test("board list query applies defaults and rejects unknown or inverted filters", () => {
  assert.deepEqual(BoardListQuerySchema.parse({}), {
    limit: BOARD_LIST_DEFAULT_LIMIT,
    scope: "all",
    sort: "updatedAt",
    order: "desc",
  });
  assert.deepEqual(
    BoardListQuerySchema.parse({
      limit: "10",
      q: "  ретро  ",
      scope: "owned",
      role: "editor",
      updatedFrom: "2026-12-01T00:00:00.000Z",
      updatedTo: "2026-12-31T23:59:59.999Z",
      sort: "title",
      order: "asc",
    }),
    {
      limit: 10,
      q: "ретро",
      scope: "owned",
      role: "editor",
      updatedFrom: "2026-12-01T00:00:00.000Z",
      updatedTo: "2026-12-31T23:59:59.999Z",
      sort: "title",
      order: "asc",
    },
  );
  assert.equal(BoardListQuerySchema.parse({ q: "   " }).q, undefined);
  for (const query of [
    { limit: "0" },
    { limit: "51" },
    { scope: "mine" },
    { role: "admin" },
    { sort: "name" },
    { extra: "1" },
    { updatedFrom: "2026-12-31T00:00:00.000Z", updatedTo: "2026-12-01T00:00:00.000Z" },
  ]) {
    assert.equal(BoardListQuerySchema.safeParse(query).success, false, JSON.stringify(query));
  }
});

test("copy accepts an optional title and rejects extra fields", () => {
  assert.deepEqual(CopyBoardRequestSchema.parse({}), {});
  assert.deepEqual(CopyBoardRequestSchema.parse({ title: "  Копия  " }), { title: "Копия" });
  assert.equal(CopyBoardRequestSchema.safeParse({ title: "   " }).success, false);
  assert.equal(CopyBoardRequestSchema.safeParse({ title: "OK", ownerId: card.id }).success, false);
});

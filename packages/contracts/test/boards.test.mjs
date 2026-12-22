import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BoardCardSchema,
  BoardListResponseSchema,
  BoardParamsSchema,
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

test("board lists accept empty arrays and validate every card", () => {
  assert.deepEqual(BoardListResponseSchema.parse([]), []);
  assert.deepEqual(BoardListResponseSchema.parse([card]), [card]);
  assert.equal(BoardListResponseSchema.safeParse([card, { ...card, id: "bad" }]).success, false);
});

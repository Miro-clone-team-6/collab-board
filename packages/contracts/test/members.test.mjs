import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BoardMemberListResponseSchema,
  BoardMemberParamsSchema,
  BoardMemberSchema,
  UpdateBoardMemberRequestSchema,
} from "@packages/contracts";

const userId = "0f1d2c3b-4a59-4687-9c0d-1e2f3a4b5c6d";
const member = { userId, name: "Аня", avatarUrl: null, role: "editor" };
const rejects = (schema, value) =>
  assert.equal(schema.safeParse(value).success, false, JSON.stringify(value));

test("board members expose name, avatar and role without email", () => {
  for (const role of ["owner", "editor", "viewer"]) {
    const expected = { ...member, role };
    const stored = { ...expected, email: "a@example.com", passwordHash: "x", inviteId: userId };
    assert.deepEqual(BoardMemberSchema.parse(stored), expected);
  }
  for (const invalid of [{ userId: "1" }, { role: "admin" }, { avatarUrl: undefined }]) {
    rejects(BoardMemberSchema, { ...member, ...invalid });
  }
  assert.deepEqual(BoardMemberListResponseSchema.parse([{ ...member, email: "x" }]), [member]);
  rejects(BoardMemberListResponseSchema, member);
});

test("a member role can only be changed to editor or viewer", () => {
  for (const role of ["editor", "viewer"]) {
    assert.deepEqual(UpdateBoardMemberRequestSchema.parse({ role }), { role });
  }
  for (const request of [{}, { role: "owner" }, { role: "admin" }, { role: "editor", userId }]) {
    rejects(UpdateBoardMemberRequestSchema, request);
  }
});

test("member params require two normalized UUIDs", () => {
  const params = { id: userId, userId };
  const upper = { id: userId.toUpperCase(), userId: userId.toUpperCase() };
  assert.deepEqual(BoardMemberParamsSchema.parse(upper), params);
  for (const invalid of [{ id: userId }, { ...params, userId: "me" }, { ...params, extra: 1 }]) {
    rejects(BoardMemberParamsSchema, invalid);
  }
});

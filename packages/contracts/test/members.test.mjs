import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BoardMemberListResponseSchema,
  BoardMemberParamsSchema,
  BoardMemberSchema,
  UpdateBoardMemberRequestSchema,
} from "@packages/contracts";

const userId = "0f1d2c3b-4a59-4687-9c0d-1e2f3a4b5c6d";
const version = "9a8b7c6d-5e4f-4321-8765-0123456789ab";
const member = { userId, name: "Аня", avatarUrl: null, role: "editor", version };
const rejects = (schema, value) =>
  assert.equal(schema.safeParse(value).success, false, JSON.stringify(value));

test("board members expose name, avatar and role without email", () => {
  for (const role of ["owner", "editor", "viewer"]) {
    const expected = { ...member, role, version: role === "owner" ? null : version };
    const stored = { ...expected, email: "a@example.com", passwordHash: "x", inviteId: userId };
    assert.deepEqual(BoardMemberSchema.parse(stored), expected);
  }
  for (const invalid of [
    { userId: "1" },
    { role: "admin" },
    { avatarUrl: undefined },
    { version: undefined },
  ]) {
    rejects(BoardMemberSchema, { ...member, ...invalid });
  }
  assert.deepEqual(BoardMemberListResponseSchema.parse([{ ...member, email: "x" }]), [member]);
  rejects(BoardMemberListResponseSchema, member);
});

test("a member role can only be changed to editor or viewer", () => {
  for (const role of ["editor", "viewer"]) {
    const request = { role, version: version.toUpperCase() };
    assert.deepEqual(UpdateBoardMemberRequestSchema.parse(request), { role, version });
  }
  for (const request of [
    {},
    { role: "editor" },
    { version },
    { role: "editor", version: "1" },
    { role: "owner", version },
    { role: "admin", version },
    { role: "editor", version, userId },
  ]) {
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

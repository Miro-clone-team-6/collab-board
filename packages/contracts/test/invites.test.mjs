import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AcceptBoardInviteRequestSchema,
  BoardInviteListResponseSchema,
  BoardInviteParamsSchema,
  BoardInviteSchema,
  CreateBoardInviteRequestSchema,
  CreatedBoardInviteSchema,
} from "@packages/contracts";

const invite = {
  id: "0f1d2c3b-4a59-4687-9c0d-1e2f3a4b5c6d",
  role: "editor",
  status: "active",
  createdAt: "2026-12-29T12:00:00.000Z",
  expiresAt: "2027-01-05T12:00:00.000Z",
  revokedAt: null,
};
const rejects = (schema, value) =>
  assert.equal(schema.safeParse(value).success, false, JSON.stringify(value));

test("create invite request accepts only editor and viewer roles", () => {
  for (const role of ["editor", "viewer"]) {
    assert.equal(CreateBoardInviteRequestSchema.safeParse({ role }).success, true, role);
  }
  for (const role of ["owner", "admin", "", null, undefined]) {
    rejects(CreateBoardInviteRequestSchema, { role });
  }
});

test("create invite request allows 1, 7 or 30 days and defaults to 7", () => {
  assert.deepEqual(CreateBoardInviteRequestSchema.parse({ role: "viewer" }), {
    role: "viewer",
    expiresInDays: 7,
  });
  for (const expiresInDays of [1, 7, 30]) {
    const request = { role: "editor", expiresInDays };
    assert.deepEqual(CreateBoardInviteRequestSchema.parse(request), request);
  }
  for (const expiresInDays of [0, 2, 31, 7.5, -1, "7", null]) {
    rejects(CreateBoardInviteRequestSchema, { role: "editor", expiresInDays });
  }
});

test("create invite request rejects extra fields", () => {
  for (const extra of [{ boardId: invite.id }, { expiresAt: null }, { token: "secret" }]) {
    rejects(CreateBoardInviteRequestSchema, { role: "editor", ...extra });
  }
});

test("invites expose only public fields and a known status", () => {
  for (const status of ["active", "expired", "revoked"]) {
    const expected = {
      ...invite,
      status,
      revokedAt: status === "revoked" ? invite.createdAt : null,
    };
    const stored = { ...expected, tokenHash: "hash", token: "secret", createdById: invite.id };
    assert.deepEqual(BoardInviteSchema.parse(stored), expected);
  }
  for (const invalid of [
    { id: "default" },
    { role: "owner" },
    { status: "deleted" },
    { createdAt: "2026-12-29" },
    { expiresAt: null },
    { revokedAt: undefined },
  ]) {
    rejects(BoardInviteSchema, { ...invite, ...invalid });
  }
});

test("a created invite carries the token in addition to the public fields", () => {
  const created = { ...invite, token: "secret" };
  assert.deepEqual(CreatedBoardInviteSchema.parse({ ...created, tokenHash: "hash" }), created);
  rejects(CreatedBoardInviteSchema, invite);
});

test("accept invite request takes a single token of 1 to 200 characters", () => {
  // Формат секрета не проверяется: неверная строка получает тот же отказ, что и неизвестная.
  for (const token of ["a", "not a token!", "a".repeat(200)]) {
    assert.deepEqual(AcceptBoardInviteRequestSchema.parse({ token }), { token });
  }
  for (const request of [
    {},
    { token: "" },
    { token: "a".repeat(201) },
    { token: 1 },
    { token: "a", role: "editor" },
  ]) {
    rejects(AcceptBoardInviteRequestSchema, request);
  }
});

test("invite lists validate every item and never expose secrets", () => {
  assert.deepEqual(BoardInviteListResponseSchema.parse([]), []);
  const stored = { ...invite, token: "secret", tokenHash: "hash" };
  assert.deepEqual(BoardInviteListResponseSchema.parse([stored]), [invite]);
  rejects(BoardInviteListResponseSchema, [invite, { ...invite, status: "deleted" }]);
  rejects(BoardInviteListResponseSchema, invite);
});

test("invite params require two normalized UUIDs", () => {
  const params = { id: invite.id, inviteId: invite.id };
  const upper = { id: invite.id.toUpperCase(), inviteId: invite.id.toUpperCase() };
  assert.deepEqual(BoardInviteParamsSchema.parse(upper), params);
  for (const invalid of [
    { id: invite.id },
    { inviteId: invite.id },
    { ...params, inviteId: "default" },
    { ...params, extra: true },
  ]) {
    rejects(BoardInviteParamsSchema, invalid);
  }
});

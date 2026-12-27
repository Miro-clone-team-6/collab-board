import assert from "node:assert/strict";
import { test } from "node:test";
import { ApplicationError } from "../dist/errors/application.error.js";
import { applicationErrorStatuses } from "../dist/errors/application-error-statuses.js";
import { BoardAccessService } from "../dist/modules/boards/board-access.service.js";

const access = new BoardAccessService();
const board = {
  ownerId: "alice",
  deletedAt: null,
  members: [
    { userId: "bob", role: "editor" },
    { userId: "carol", role: "viewer" },
  ],
};

function expectDenial(operation, code, status) {
  assert.throws(operation, (error) => {
    assert.ok(error instanceof ApplicationError);
    assert.equal(error.code, code);
    assert.equal(applicationErrorStatuses.get(error.code), status);
    return true;
  });
}

for (const [userId, role, allowed] of [
  ["alice", "owner", ["read", "edit", "rename", "delete"]],
  ["bob", "editor", ["read", "edit", "rename"]],
  ["carol", "viewer", ["read"]],
]) {
  for (const action of ["read", "edit", "rename", "delete"]) {
    if (allowed.includes(action)) {
      test(`${role} can ${action} the board`, () => {
        assert.equal(access.requireAccess(board, userId, action), role);
      });
    } else {
      test(`${role} gets 403 for ${action} on a visible board`, () => {
        expectDenial(() => access.requireAccess(board, userId, action), "BOARD_FORBIDDEN", 403);
      });
    }
  }
}

test("ownership takes precedence over a viewer membership", () => {
  const duplicate = { ...board, members: [{ userId: "alice", role: "viewer" }] };
  assert.equal(access.requireAccess(duplicate, "alice", "delete"), "owner");
});

for (const action of ["read", "edit", "rename", "delete"]) {
  test(`${action} hides missing boards and boards belonging to other users`, () => {
    expectDenial(() => access.requireAccess(null, "alice", action), "BOARD_NOT_FOUND", 404);
    expectDenial(() => access.requireAccess(board, "dave", action), "BOARD_NOT_FOUND", 404);
  });

  test(`${action} hides deleted boards from every role`, () => {
    const deleted = { ...board, deletedAt: new Date() };
    for (const userId of ["alice", "bob", "carol", "dave"]) {
      expectDenial(() => access.requireAccess(deleted, userId, action), "BOARD_NOT_FOUND", 404);
    }
  });
}

test("a previous grant does not survive a downgrade or removal", () => {
  assert.equal(access.requireAccess(board, "bob", "rename"), "editor");
  const downgraded = { ...board, members: [{ userId: "bob", role: "viewer" }] };
  expectDenial(() => access.requireAccess(downgraded, "bob", "rename"), "BOARD_FORBIDDEN", 403);
  const revoked = { ...board, members: [] };
  expectDenial(() => access.requireAccess(revoked, "bob", "read"), "BOARD_NOT_FOUND", 404);
});

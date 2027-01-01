import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { BoardAccessChanges } from "../dist/modules/boards/board-access-changes.js";
import { startBoardsApp } from "./boards-app.mjs";

const owner = randomUUID();
const member = randomUUID();
const boardId = randomUUID();
const version = randomUUID();
const url = `/api/v1/boards/${boardId}/members/${member}`;
const stored = { userId: member, role: "editor", version, user: { name: "M", avatarUrl: null } };

// Клиент, у которого транзакция падает на COMMIT или до записи.
function failingPrisma(failure) {
  const tx = {
    $executeRaw: async () => 0,
    $queryRaw: async () => [{ ownerId: owner }],
    boardMember: {
      findUnique: async () => {
        if (failure === "before write") throw new Error("read failed");
        return stored;
      },
      update: async () => ({ ...stored, role: "viewer" }),
      delete: async () => stored,
    },
  };
  return {
    user: { findUnique: async ({ where }) => ({ id: where.id }) },
    $transaction: async (callback) => {
      await callback(tx);
      throw new Error("COMMIT was not acknowledged");
    },
  };
}

for (const [failure, expected] of [
  ["on commit", [[boardId, member]]],
  ["before write", []],
]) {
  for (const [method, body] of [["PATCH", { role: "viewer", version }], ["DELETE"]]) {
    test(`${method} failing ${failure} disconnects the member only if the write may exist`, async (t) => {
      const { app, request } = await startBoardsApp(t, failingPrisma(failure));
      const changes = app.get(BoardAccessChanges);
      const invalidated = [];
      changes.onInvalidate((...args) => invalidated.push(args));

      const response = await request(method, url, { userId: owner, body });
      assert.equal(response.status, 500);
      assert.deepEqual(invalidated, expected);
      assert.equal(changes.isChanging(boardId), false);
    });
  }
}
